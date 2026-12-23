/** @jsxImportSource react */
import type { RoomPerson } from "@brains/contracts";
import type {
  ChatPerson,
  ChatReaders,
  ChatSharing as Sharing,
} from "@brains/contracts/chat";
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
import { Choice, PeoplePicker } from "./people-picker";
import { Face, Faces, SquareFace } from "./room-face";
import { firstName } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";
import type { ChatReadersState } from "./use-chat-readers";

const asRoomPerson = ({ id, name, you }: ChatPerson): RoomPerson => ({
  id,
  name,
  ...(you && { is: "you" as const }),
});

const names = (people: readonly ChatPerson[]): string =>
  people.map(({ name }) => firstName(name)).join(", ");

/** Who can read this chat, in one line. */
export function whoReadsChat(readers: ChatReaders): string {
  const { sharing, groupName } = readers;
  switch (sharing?.kind) {
    case undefined:
      return "Only you";
    case "team":
      return "Shared with the team";
    case "group":
      return groupName ? `Shared with ${groupName}` : "Only you";
    case "people": {
      const [owner, ...others] = readers.readers;
      if (owner && !owner.you) return `Shared by ${owner.name}`;
      return others.length > 0 ? `Shared with ${names(others)}` : "Only you";
    }
  }
}

export function ChatWho({
  state,
}: {
  state: ChatReadersState;
}): ReactElement | null {
  const { readers } = state;
  if (!readers) return null;
  return (
    <button
      type="button"
      className={chatClass("studio-chat-who", roomStyles.who)}
      aria-haspopup="dialog"
      onClick={state.open}
    >
      <Faces people={readers.readers.map(asRoomPerson)} />
      <span className={chatClass("", roomStyles.whoText)}>
        {whoReadsChat(readers)}
      </span>
    </button>
  );
}

export function ChatShareButton({
  state,
}: {
  state: ChatReadersState;
}): ReactElement | null {
  const { readers } = state;
  if (!readers?.owned || !canShare(readers)) return null;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-haspopup="dialog"
      onClick={state.open}
    >
      {readers.sharing ? "Sharing" : "Share"}
    </Button>
  );
}

/** A chat from before chats had owners cannot be given to anyone. */
const canShare = ({ readers, owned }: ChatReaders): boolean =>
  readers[0]?.you === true && (owned?.people.length ?? 0) > 0;

export function ChatSharing({
  state,
}: {
  state: ChatReadersState;
}): ReactElement | null {
  const { readers, isOpen, close, share } = state;
  if (!readers || !isOpen) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent>
        {readers.owned && canShare(readers) ? (
          <ShareForm
            readers={readers}
            owned={readers.owned}
            share={share}
            onClose={close}
          />
        ) : (
          <Readers readers={readers} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Readers({ readers }: { readers: ChatReaders }): ReactElement {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Who reads this chat</DialogTitle>
        <DialogDescription>
          {readers.sharing
            ? "These people read this chat from the beginning and can go on with it."
            : "Nobody else reads this chat."}
        </DialogDescription>
      </DialogHeader>
      <div className={chatClass("", roomStyles.choices)}>
        {readers.readers.map((person, index) => (
          <div key={person.id} className={chatClass("", roomStyles.person)}>
            <Face person={asRoomPerson(person)} />
            <span className={chatClass("", roomStyles.rowCopy)}>
              {person.name}
              {(person.you || index === 0) && (
                <small className={chatClass("", chatLayout.sessionNote)}>
                  {person.you ? "You" : "Shares this chat"}
                </small>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Who it would be shared with, and how many others that is now. */
function choiceOf(
  pick: string,
  chosen: readonly string[],
  owned: NonNullable<ChatReaders["owned"]>,
): { sharing: Sharing | null; count: number } {
  if (pick === "me") return { sharing: null, count: 0 };
  if (pick === "team")
    return { sharing: { kind: "team" }, count: owned.people.length };
  if (pick === "people")
    return {
      sharing: { kind: "people", personIds: [...chosen] },
      count: chosen.length,
    };
  const group = owned.groups.find(({ id }) => id === pick);
  return {
    sharing: { kind: "group", groupId: pick },
    count: group?.people.filter(({ you }) => !you).length ?? 0,
  };
}

function initialPick(sharing: Sharing | null): string {
  if (!sharing) return "me";
  return sharing.kind === "group" ? sharing.groupId : sharing.kind;
}

function ShareForm(props: {
  readers: ChatReaders;
  owned: NonNullable<ChatReaders["owned"]>;
  share: ChatReadersState["share"];
  onClose: () => void;
}): ReactElement {
  const { readers, owned } = props;
  const [pick, setPick] = useState(() => initialPick(readers.sharing));
  const [chosen, setChosen] = useState<string[]>(() =>
    readers.sharing?.kind === "people"
      ? readers.sharing.personIds.filter((id) =>
          owned.people.some((person) => person.id === id),
        )
      : [],
  );
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  const { sharing, count } = choiceOf(pick, chosen, owned);
  const isWorking = state === "working";
  const save = async (): Promise<void> => {
    setState("working");
    try {
      await props.share(sharing);
      props.onClose();
    } catch {
      // The brain's log has the reason; here they can try it again.
      setState("failed");
    }
  };
  const [first] = owned.people;
  const you = readers.readers[0];
  const option = (
    id: string,
    face: ReactElement,
    title: string,
    note: string,
  ): ReactElement => (
    <Choice
      key={id}
      isRadio
      face={face}
      title={title}
      note={note}
      checked={pick === id}
      onChoose={() => setPick(id)}
    />
  );
  return (
    <>
      <DialogHeader>
        <DialogTitle>Who can see this chat?</DialogTitle>
        <DialogDescription>
          They read it from the beginning and can go on with it under their own
          names.
        </DialogDescription>
      </DialogHeader>
      {state === "failed" && (
        <p role="alert" className={chatClass("", chatLayout.error)}>
          This did not work. Try it again.
        </p>
      )}
      <div
        role="radiogroup"
        aria-label="Who can see this chat"
        className={chatClass("", roomStyles.choices)}
      >
        {you &&
          option(
            "me",
            <Face person={asRoomPerson(you)} />,
            "Just me",
            "Admins do not see it either",
          )}
        {option(
          "team",
          <SquareFace name="Team" />,
          "The team",
          `Everyone on the team, ${owned.people.length} ${owned.people.length === 1 ? "other" : "others"}`,
        )}
        {owned.groups.map((group) =>
          option(
            group.id,
            <SquareFace name={group.name} />,
            group.name,
            groupNote(group.people),
          ),
        )}
        {first &&
          option(
            "people",
            <SquareFace name="+" />,
            "Certain people",
            "Choose who",
          )}
      </div>
      {pick === "people" && (
        <PeoplePicker
          people={owned.people.map(asRoomPerson)}
          chosen={chosen}
          onChange={setChosen}
        />
      )}
      {sharing && owned.held > 0 && (
        <div role="note" className={chatClass("", roomStyles.notice)}>
          <strong>
            {owned.held === 1
              ? "One answer stays with you"
              : `${owned.held} answers stay with you`}
          </strong>
          <br />
          {owned.held === 1
            ? "It may hold something they cannot see. Your question and this answer are left out for them."
            : "They may hold something the others cannot see. Your questions and these answers are left out for them."}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          disabled={isWorking || (sharing !== null && count === 0)}
          onClick={() => void save()}
        >
          {isWorking
            ? "Saving…"
            : sharing
              ? `Share with ${count} ${count === 1 ? "person" : "people"}`
              : "Keep it to myself"}
        </Button>
      </DialogFooter>
    </>
  );
}

function groupNote(people: readonly ChatPerson[]): string {
  const others = people.filter(({ you }) => !you);
  if (others.length === 0) return "Nobody else is in this group yet";
  const who =
    others.length > 3
      ? `${others.length} others`
      : others.map(({ name }) => firstName(name)).join(" and ");
  return `${who}, and whoever joins this group`;
}
