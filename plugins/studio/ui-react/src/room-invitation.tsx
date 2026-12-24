/** @jsxImportSource react */
import type { RoomInvitation, RoomPerson } from "@brains/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { PeoplePicker } from "./people-picker";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** Another team asks this one into a room: who comes, if anyone? */
export function AnswerInvitation(props: {
  invitation: RoomInvitation;
  /** Everyone on the team, who answers first. */
  team: RoomPerson[];
  brainName: string;
  /** Another Matrix app holds the keys to what the one who answers reads. */
  readsElsewhere?: boolean | undefined;
  /** Without people, it is declined. */
  onAnswer: (people: string[]) => Promise<void>;
  onClose: () => void;
}): ReactElement {
  const { invitation, team } = props;
  const [chosen, setChosen] = useState<string[]>(
    team.slice(0, 1).map(({ id }) => id),
  );
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  const isWorking = state === "working";
  const answer = async (people: string[]): Promise<void> => {
    setState("working");
    try {
      await props.onAnswer(people);
      props.onClose();
    } catch {
      // The brain's log has the reason; here they can try it again.
      setState("failed");
    }
  };
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{invitation.name}</DialogTitle>
          <DialogDescription>
            {invitation.from} of {invitation.team.name} invites your team to a
            room with theirs. Your brain trusts theirs, at {invitation.team.id}.
          </DialogDescription>
        </DialogHeader>
        <div>
          <span className={chatClass("", roomStyles.field)}>
            Who takes part?
          </span>
          <PeoplePicker people={team} chosen={chosen} onChange={setChosen} />
        </div>
        <ul className={chatClass("", roomStyles.points)}>
          <li>
            {props.readsElsewhere
              ? "You read what is said from now on in your Matrix app, not here: only that app can open your messages. Accept the invitation there too."
              : "You read what is said from now on."}
          </li>
          <li>
            {props.brainName} comes along, and says only what both teams may
            see.
          </li>
          <li>Your team can leave at any time.</li>
        </ul>
        {state === "failed" && (
          <p role="alert" className={chatClass("", chatLayout.error)}>
            This did not work. Try it again.
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isWorking}
            onClick={() => void answer([])}
          >
            Decline
          </Button>
          <Button
            type="button"
            disabled={isWorking || chosen.length === 0}
            onClick={() => void answer(chosen)}
          >
            {isWorking ? "One moment…" : "Join"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
