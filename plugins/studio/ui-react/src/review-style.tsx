import { StudioStatus } from "./studio-status";
import { Button, useAction } from "@brains/app-ui-react";
import { useRef, type ReactElement } from "react";
import {
  styles,
  type Style,
  type StyleResult,
  type ReviewStyle,
} from "../../src/review-style";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

/** The choices as they were last read or saved, and what there is to say. */
interface Preferences {
  readonly read: StyleResult;
  readonly notice: string;
}

export function ReviewPreferences({
  session,
  correction,
}: {
  session: string;
  correction: string;
}): ReactElement {
  const api = useStudioApi();
  const owner = useRef(studioPrincipalId()).current;
  const loading = useAction<Preferences, string>();
  const { said } = loading;
  const shown = typeof said === "object" ? said : undefined;
  const current = shown?.read;
  const busy = loading.running;
  async function load(input: {
    save?: ReviewStyle;
    correction?: string;
  }): Promise<void> {
    if (!owner || owner !== studioPrincipalId()) return;
    await loading.run(
      async () => {
        const result = await api.rooms.reviewStyle(owner, {
          kind: "review-style",
          session,
          ...input,
        });
        if (owner !== studioPrincipalId()) return shown && { done: shown };
        return {
          done: {
            read: {
              ...result,
              // What the message asked for stays on offer while one of it is saved.
              suggestions:
                result.suggestions ??
                (input.save ? current?.suggestions : undefined),
            },
            notice: input.save
              ? "Private preferences updated."
              : !result.suggestions
                ? ""
                : !result.suggestions.length
                  ? "No lasting writing preference found. Nothing saved."
                  : result.suggestions.every((s) => result.choices.includes(s))
                    ? "Already remembered."
                    : "",
          },
        };
      },
      {
        // A lost write response is ambiguous. Discard stale choices and require a fresh read.
        failed:
          "Could not confirm preferences. Check again before making changes.",
        saying: shown,
      },
    );
  }
  const offered = current?.suggestions?.filter(
    (suggestion) => !current.choices.includes(suggestion),
  );
  const save = (choices: Style[]): void => {
    if (current) void load({ save: { choices, revision: current.revision } });
  };
  return (
    <div className={chatClass("", chatLayout.cards)}>
      {!current ? (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void load({})}
        >
          Private review preferences
        </Button>
      ) : (
        <>
          <p>
            Only for my private project reviews. The brain keeps the choices,
            not a copy of this message.
          </p>
          {current.choices.map((choice) => (
            <Button
              key={choice}
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => save(current.choices.filter((s) => s !== choice))}
            >
              Forget: {styles[choice]}
            </Button>
          ))}
          {offered?.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              disabled={busy}
              onClick={() => save([...current.choices, suggestion])}
            >
              Remember: {styles[suggestion]}
            </Button>
          ))}
          {!current.suggestions?.length && correction.length <= 4000 && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void load({ correction })}
            >
              Suggest a preference from this message
            </Button>
          )}
        </>
      )}
      {busy ? (
        <StudioStatus tone="busy">Checking preferences…</StudioStatus>
      ) : loading.failure ? (
        <StudioStatus tone="error">{loading.failure}</StudioStatus>
      ) : (
        shown?.notice && <StudioStatus tone="info">{shown.notice}</StudioStatus>
      )}
    </div>
  );
}
