/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import { dictationMachine, type DictationState } from "./dictation-machine";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

interface Recognition {
  start(): void;
  abort(): void;
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: () => void;
  onend: () => void;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  }
}

/** One utterance, reviewed locally before it becomes a normal chat draft. */
export function Dictation({
  insert,
  disabled,
}: {
  insert: (text: string) => void;
  disabled: boolean;
}): ReactElement {
  const Recognizer =
    typeof window === "undefined"
      ? undefined
      : (window.SpeechRecognition ?? window.webkitSpeechRecognition);
  const active = useRef<Recognition | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<DictationState>({ kind: "resting" });
  const listening = state.kind === "listening";
  const [text, setText] = useState("");
  function move(
    step: Parameters<typeof dictationMachine.next>[1],
    next: DictationState,
  ): void {
    setState((current) => stepped(dictationMachine, current, step, next));
  }
  function abort(): void {
    const session = active.current;
    active.current = null;
    session?.abort();
  }
  useEffect(() => abort, []);
  function close(): void {
    abort();
    setOpen(false);
    setText("");
    move("close", { kind: "resting" });
  }
  function start(): void {
    if (!Recognizer || active.current || disabled) return;
    move("start", { kind: "listening" });
    try {
      const session = new Recognizer();
      active.current = session;
      session.onresult = (event): void => {
        if (active.current !== session) return;
        const phrase = Array.from(event.results, (r) => r[0]?.transcript ?? "")
          .join(" ")
          .trim();
        if (phrase) setText((old) => (old ? `${old} ${phrase}` : phrase));
      };
      session.onerror = (): void => {
        if (active.current === session) {
          active.current = null;
          move("fail", {
            kind: "failed",
            notice: "Could not hear you. Check microphone access or try again.",
          });
        }
      };
      session.onend = (): void => {
        if (active.current === session) {
          active.current = null;
          move("end", { kind: "resting" });
        }
      };
      session.start();
    } catch {
      // Some browsers expose the constructor but reject startup synchronously.
      // Keep any prior transcript editable instead of discarding it on failure.
      active.current = null;
      move("fail", {
        kind: "failed",
        notice: "Voice input is unavailable. You can still type your message.",
      });
    }
  }
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Dictate message"
        title="Dictate message"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <StudioPhoneIcon name="microphone" />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Dictate message</DialogTitle>
          {Recognizer ? (
            <div className={chatClass("", chatLayout.details)}>
              <p>
                Your browser may send audio to its speech service. Start only
                when you’re ready. Review the transcript before adding it to
                your draft.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  if (listening) {
                    abort();
                    move("end", { kind: "resting" });
                  } else start();
                }}
              >
                {listening ? "Cancel listening" : "Start listening"}
              </Button>
              {listening && (
                <StudioStatus tone="busy">
                  Listening… Finish speaking to stop.
                </StudioStatus>
              )}
              {state.kind === "failed" && (
                <StudioStatus tone="error">{state.notice}</StudioStatus>
              )}
              <textarea
                aria-label="Transcript"
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={chatClass("", chatLayout.findField)}
              />
              <Button
                type="button"
                disabled={disabled || listening || !text.trim()}
                onClick={() => {
                  insert(text.trim());
                  close();
                }}
              >
                Add to draft
              </Button>
            </div>
          ) : (
            <p>
              This browser doesn’t support voice recognition. Try the microphone
              on your device’s keyboard instead.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
