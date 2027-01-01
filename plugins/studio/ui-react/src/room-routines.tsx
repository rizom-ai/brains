/** @jsxImportSource react */
import { StudioActionStatus } from "./studio-status";
import { Button, Textarea, useAction } from "@brains/app-ui-react";
import type { Room } from "@brains/contracts";
import { useState, type ReactElement } from "react";
import { studioRoomPath } from "../../src/chat-workspace";
import type { PlanAction, Rule } from "../../src/room-plan-contract";
import { canAskIn } from "./room-ask";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import { useRoomPlan } from "./use-room-plan";

const DAY = 86_400_000;
const MOST = 4;

const STATES: Record<Rule["status"], string> = {
  scheduled: "Waiting for its first look",
  checking: "Looking now",
  matched: "Found something",
  quiet: "Nothing new",
  started: "Started",
  busy: "Skipped: you had asked something else here",
  failed: "The last look failed",
};

/** What the brain does for them in this room by itself. */
export function RoomRoutines({ room }: { room: Room }): ReactElement | null {
  const { plan, save } = useRoomPlan();
  const [topic, setTopic] = useState("");
  const [question, setQuestion] = useState("");
  const [first, setFirst] = useState("");
  const [cadence, setCadence] = useState<"daily" | "weekly">("daily");
  const changing = useAction();
  const isWorking = changing.running;
  if (!plan || !canAskIn(room)) return null;
  const { revision } = plan;
  const here = plan.rules.filter(({ roomId }) => roomId === room.id);
  const isFull = plan.rules.length >= MOST;
  const date = Date.parse(first);
  const isDateGood = date > Date.now() && date <= Date.now() + 7 * DAY;
  const change = (action: PlanAction): Promise<boolean> => {
    const failed = "Could not confirm. Check the list above.";
    return changing.run(
      async () => {
        if (!(await save(action))) return { failed };
        // What was typed while it was saved stays.
        if (action.kind === "watch")
          setTopic((typed) => (typed === topic ? "" : typed));
        if (action.kind === "schedule")
          setQuestion((typed) => (typed === question ? "" : typed));
        return { done: "Saved." };
      },
      { failed },
    );
  };
  return (
    <section
      aria-label="What the brain watches here for you"
      className={chatClass("", roomStyles.preference)}
    >
      <h3 className={chatClass("", roomStyles.asideHeading)}>
        The brain, for you
      </h3>
      {here.map((rule) => (
        <div key={rule.id} className={chatClass("", roomStyles.preference)}>
          <strong>{rule.topic}</strong>
          <small>
            {rule.cadence
              ? `${rule.cadence === "daily" ? "Daily" : "Weekly"} · ${rule.remaining ? `next ${new Date(rule.next).toLocaleString()}` : "finished"}`
              : STATES[rule.status]}
            {rule.skipped &&
              ". More was said than one look can read: open the room for the rest."}
          </small>
          {rule.match && (
            <a href={studioRoomPath(room.id, rule.match)}>What it found</a>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isWorking}
            aria-label={`Stop: ${rule.topic}`}
            onClick={() => void change({ kind: "stop", revision, id: rule.id })}
          >
            Stop
          </Button>
        </div>
      ))}
      {isFull ? (
        <p className={chatClass("", roomStyles.asideText)}>
          You have {MOST} of these, the most there can be. Stop one to start
          another.
        </p>
      ) : (
        <>
          <form
            className={chatClass("", roomStyles.preference)}
            onSubmit={(event) => {
              event.preventDefault();
              if (topic.trim())
                void change({
                  kind: "watch",
                  revision,
                  roomId: room.id,
                  topic,
                });
            }}
          >
            <label className={chatClass("", roomStyles.field)}>
              Watch for a topic
              <input
                className={chatClass("", roomStyles.control)}
                maxLength={120}
                placeholder="e.g. risks to the delivery date"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
              />
            </label>
            <small>
              For 24 hours the brain looks at new messages here every 15
              minutes. What it finds is in For you.
            </small>
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              disabled={isWorking || !topic.trim()}
            >
              Watch for a day
            </Button>
          </form>
          <details>
            <summary>Ask something regularly</summary>
            <form
              className={chatClass("", roomStyles.preference)}
              onSubmit={(event) => {
                event.preventDefault();
                if (question.trim() && isDateGood)
                  void change({
                    kind: "schedule",
                    revision,
                    roomId: room.id,
                    topic: question,
                    first: date,
                    cadence,
                  });
              }}
            >
              <Textarea
                aria-label="What to ask regularly"
                maxLength={1200}
                placeholder="Summarize launch risks and open questions"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
              />
              <label className={chatClass("", roomStyles.field)}>
                First time, within seven days
                <input
                  type="datetime-local"
                  className={chatClass("", roomStyles.control)}
                  value={first}
                  onChange={(event) => setFirst(event.target.value)}
                />
              </label>
              <select
                aria-label="How often"
                className={chatClass("", roomStyles.control)}
                value={cadence}
                onChange={(event) =>
                  setCadence(
                    event.target.value === "weekly" ? "weekly" : "daily",
                  )
                }
              >
                <option value="daily">Daily, 7 times</option>
                <option value="weekly">Weekly, 4 times</option>
              </select>
              <small>
                Recent messages and your question go to the brain each time,
                also when Chat is closed. Nothing is posted. Each answer
                replaces the last and is kept for a day.
              </small>
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={isWorking || !question.trim() || !isDateGood}
              >
                Start
              </Button>
            </form>
          </details>
        </>
      )}
      <StudioActionStatus inline state={changing.state} busy="Saving…" />
    </section>
  );
}
