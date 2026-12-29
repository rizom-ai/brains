import { Button } from "@brains/app-ui-react";
import { useRef, useState, type ReactElement } from "react";
import {
  styles,
  type Style,
  type StyleResult,
  type ReviewStyle,
} from "../../src/review-style";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

export function ReviewPreferences({
  session,
  correction,
}: {
  session: string;
  correction: string;
}): ReactElement {
  const api = useStudioApi();
  const owner = useRef(studioPrincipalId()).current;
  const [current, show] = useState<StyleResult>();
  const [notice, tell] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  async function load(input: {
    save?: ReviewStyle;
    correction?: string;
  }): Promise<void> {
    if (lock.current || !owner || owner !== studioPrincipalId()) return;
    lock.current = true;
    wait(true);
    try {
      const result = await api.rooms.reviewStyle(owner, {
        kind: "review-style",
        session,
        ...input,
      });
      if (owner !== studioPrincipalId()) return;
      show(result);
      tell(
        input.save
          ? "Private preferences updated."
          : result.suggestion === "none"
            ? "No lasting writing preference found. Nothing saved."
            : "",
      );
    } catch {
      // A lost write response is ambiguous. Discard stale choices and require a fresh read.
      show(undefined);
      tell("Could not confirm preferences. Check again before making changes.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const suggestion = current?.suggestion;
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
          {suggestion && suggestion !== "none" ? (
            current.choices.includes(suggestion) ? (
              <span>Already remembered: {styles[suggestion]}</span>
            ) : (
              <Button
                type="button"
                disabled={busy}
                onClick={() => save([...current.choices, suggestion])}
              >
                Remember: {styles[suggestion]}
              </Button>
            )
          ) : (
            correction.length <= 4000 && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void load({ correction })}
              >
                Suggest a preference from this message
              </Button>
            )
          )}
        </>
      )}
      <span role="status">{busy ? "Checking…" : notice}</span>
    </div>
  );
}
