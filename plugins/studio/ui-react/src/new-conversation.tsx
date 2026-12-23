/** @jsxImportSource react */
import {
  ROOM_NAME_MAX_LENGTH,
  type RoomOpenInput,
  type RoomPerson,
} from "@brains/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@brains/app-ui-react";
import { useState, type FormEvent, type ReactElement } from "react";
import { Choice, PeoplePicker } from "./people-picker";
import { Face, SquareFace } from "./room-face";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

type Step = "what" | "person" | "room";
const TITLES: Record<Step, [title: string, description: string]> = {
  what: ["Start something", "Who is it for?"],
  person: ["Message somebody", "Just the two of you, without the brain."],
  room: ["Open a room", "A few people, about one thing."],
};

/** Everything one can start: with someone, with some, or with the brain. */
export function NewConversation(props: {
  people: RoomPerson[];
  brainName: string;
  /** Resolves once the conversation is there and shown. */
  open: (input: RoomOpenInput) => Promise<void>;
  onAskBrain: () => void;
  onClose: () => void;
}): ReactElement {
  const { people, brainName } = props;
  const [step, setStep] = useState<Step>("what");
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [brain, setBrain] = useState(true);
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  const brainPerson: RoomPerson = { id: "brain", name: brainName, is: "brain" };
  const isOpening = state === "opening";
  const open = async (input: RoomOpenInput): Promise<void> => {
    setState("opening");
    try {
      await props.open(input);
      props.onClose();
    } catch {
      // The brain's log has the reason; here they can try it again.
      setState("failed");
    }
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!name.trim() || chosen.length === 0 || isOpening) return;
    void open({ kind: "room", name: name.trim(), people: chosen, brain });
  };
  const [title, description] = TITLES[step];
  const [first] = people;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {state === "failed" && (
          <p role="alert" className={chatClass("", chatLayout.error)}>
            This did not work. Try it again.
          </p>
        )}
        {step === "what" && (
          <div className={chatClass("", roomStyles.choices)}>
            {first && (
              <Choice
                face={<Face person={first} />}
                title="Message somebody"
                note="Just the two of you"
                onChoose={() => setStep("person")}
              />
            )}
            {first && (
              <Choice
                face={<SquareFace name="#" />}
                title="Open a room"
                note="A few people, about one thing"
                onChoose={() => setStep("room")}
              />
            )}
            <Choice
              face={<Face person={brainPerson} />}
              title="Ask the brain"
              note="A new chat about one topic"
              onChoose={props.onAskBrain}
            />
          </div>
        )}
        {step === "person" && (
          <div className={chatClass("", roomStyles.choices)}>
            {people.map((person) => (
              <Choice
                key={person.id}
                face={<Face person={person} />}
                title={person.name}
                disabled={isOpening}
                onChoose={() =>
                  void open({ kind: "person", person: person.id })
                }
              />
            ))}
          </div>
        )}
        {step === "room" && (
          <form onSubmit={submit} className={chatClass("", roomStyles.form)}>
            <label className={chatClass("", roomStyles.field)}>
              Name
              <Input
                autoFocus
                value={name}
                maxLength={ROOM_NAME_MAX_LENGTH}
                onChange={({ target }) => setName(target.value)}
              />
            </label>
            <div>
              <span className={chatClass("", roomStyles.field)}>
                Who is in it
              </span>
              <PeoplePicker
                people={people}
                chosen={chosen}
                onChange={setChosen}
              />
              <Choice
                face={<Face person={brainPerson} />}
                title={`${brainName}, the brain`}
                note={
                  brain
                    ? "Answers when asked, with what everyone here may see"
                    : "Left out: nothing said here is remembered"
                }
                checked={brain}
                onChoose={() => setBrain(!brain)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={props.onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!name.trim() || chosen.length === 0 || isOpening}
              >
                {isOpening ? "Opening…" : "Open room"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
