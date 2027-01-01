/** @jsxImportSource react */
import {
  ROOM_FILE_MAX_BYTES,
  ROOM_MESSAGE_MAX_LENGTH,
  type Room,
  type RoomPerson,
} from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import { flushSync } from "react-dom";
import { RoomActivity } from "./room-activity";
import { brainNote } from "./room-brain";
import {
  completeMention,
  mentionOf,
  roomAudience,
  roomSuggestions,
} from "./room-mentions";
import { Quote } from "./room-message-text";
import { firstName, othersIn, withQuote } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { StudioStatus } from "./studio-status";
import { StudioPhoneIcon } from "./studio-phone-icon";
import type { RoomDraft } from "./room-outbox";

/** Text not sent yet, by room, while Studio stays open. */
const drafts = new Map<string, string>();

/** Where one writes in a room: text, mentions and files. */
export function RoomComposer(props: {
  room: Room;
  thread: string | undefined;
  browsing: boolean;
  visible: boolean;
  seen: string | undefined;
  /** What the message answers, in short. */
  answering: string | undefined;
  onStopAnswering: () => void;
  /** What of the entry it is about. */
  passage: string | undefined;
  onDropPassage: (() => void) | undefined;
  /** Without text, only the files are sent. */
  onSend: (text: RoomDraft["text"], files: File[]) => void;
}): ReactElement {
  const { id, name, kind } = props.room;
  const prompt = props.thread
    ? "Reply in thread"
    : {
        brain: `Ask ${name}`,
        person: `Message ${firstName(name)}`,
        room: `Message ${props.room.about ? othersIn(props.room) : name}`,
        team: `Message ${name}`,
        group: `Message ${name}`,
      }[kind];
  const draftKey = JSON.stringify([
    id,
    props.room.people.find((p) => p.is === "you")?.id,
    props.thread,
  ]);
  const [draft, setDraft] = useState(() => ({
    key: draftKey,
    text: drafts.get(draftKey) ?? "",
  }));
  const text =
    draft.key === draftKey ? draft.text : (drafts.get(draftKey) ?? "");
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const audience = roomAudience(props.room, text);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const timer = setTimeout(() => setTyping(false), 4000);
    return (): void => clearTimeout(timer);
  }, [text, typing]);
  const [suggested, setSuggested] = useState<RoomPerson[]>([]);
  const [chosen, setChosen] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [tooLarge, setTooLarge] = useState<string[]>([]);
  useEffect(() => {
    setSuggested([]);
    setTyping(false);
  }, [draftKey]);
  const attach = (added: File[]): void => {
    const fits = ({ size }: File): boolean => size <= ROOM_FILE_MAX_BYTES;
    setFiles((waiting) => [...waiting, ...added.filter(fits)]);
    setTooLarge(added.filter((file) => !fits(file)).map((file) => file.name));
  };
  useEffect(() => {
    if (props.answering) field.current?.focus();
  }, [props.answering]);
  const suggest = (value: string, cursor: number): void => {
    setSuggested(roomSuggestions(props.room, value, cursor));
    setChosen(0);
  };
  const pick = (person: RoomPerson): void => {
    const cursor = field.current?.selectionStart ?? text.length;
    const next = completeMention(
      text,
      cursor,
      mentionOf(person, props.room.people, props.room.teams),
    );
    // At once, or what is typed next lands in the wrong place.
    flushSync(() => {
      change(next.text);
      setSuggested([]);
    });
    field.current?.focus();
    field.current?.setSelectionRange(next.cursor, next.cursor);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    // Enter that picks a character in an input method sends nothing.
    if (event.nativeEvent.isComposing) return;
    const person = suggested[chosen];
    if (person) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setChosen((chosen + step + suggested.length) % suggested.length);
        return;
      }
      if (event.key === "Escape") {
        setSuggested([]);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pick(person);
        return;
      }
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    form.current?.requestSubmit();
  };
  const change = (value: string): void => {
    setDraft({ key: draftKey, text: value });
    if (value) drafts.set(draftKey, value);
    else drafts.delete(draftKey);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (
      props.browsing ||
      (props.thread && files.length > 0) ||
      (!text.trim() && files.length === 0)
    )
      return;
    setTyping(false);
    props.onSend(text.trim(), files);
    change("");
    setFiles([]);
    setTooLarge([]);
    setSuggested([]);
  };
  return (
    <div hidden={props.browsing} className={chatClass("", chatLayout.composer)}>
      {props.thread && files.length > 0 && (
        <StudioStatus inline tone="error">
          Files go to the main room. Remove them to reply here.
        </StudioStatus>
      )}
      {kind !== "brain" && (
        <RoomActivity
          room={props.room}
          visible={props.visible}
          seen={props.seen}
          typing={typing}
        />
      )}
      {audience && (
        <small role="status">
          {audience === "everyone"
            ? "Mentions everyone in this room, including other teams."
            : "Mentions people sharing active status in this Studio room."}
        </small>
      )}
      {suggested.length > 0 && (
        <div
          id="room-people"
          role="listbox"
          aria-label="People to mention"
          className={chatClass("", chatLayout.actions)}
        >
          {suggested.map((person, index) => (
            <Button
              key={person.id}
              id={`room-person-${index}`}
              type="button"
              role="option"
              tabIndex={-1}
              size="sm"
              variant={index === chosen ? "default" : "secondary"}
              aria-selected={index === chosen}
              // Keeps the cursor in the message.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(person)}
            >
              @{person.name}
              {brainNote(person, props.room)}
            </Button>
          ))}
        </div>
      )}
      {props.answering && (
        <div className={chatClass("", chatLayout.actions)}>
          <Quote text={props.answering} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onStopAnswering}
          >
            Don’t reply
          </Button>
        </div>
      )}
      {props.passage && (
        <div className={chatClass("", chatLayout.actions)}>
          <Quote text={props.passage} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onDropPassage}
          >
            Don’t quote
          </Button>
        </div>
      )}
      {files.length > 0 && (
        <div className={chatClass("", chatLayout.actions)}>
          {files.map((file, index) => (
            <Button
              key={index}
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Remove ${file.name}`}
              onClick={() => setFiles(files.filter((one) => one !== file))}
            >
              {file.name} ×
            </Button>
          ))}
        </div>
      )}
      {tooLarge.length > 0 && (
        <StudioStatus tone="error">
          {tooLarge.join(", ")}: too large. The limit is{" "}
          {ROOM_FILE_MAX_BYTES / 1024 / 1024} MB.
        </StudioStatus>
      )}
      <form
        ref={form}
        onSubmit={submit}
        className={chatClass("", chatLayout.form, chatLayout.phoneForm)}
      >
        <label
          className={chatClass(
            "",
            chatLayout.attachButton,
            chatLayout.attachIcon,
          )}
          title="Attach files"
        >
          <StudioPhoneIcon name="create" />
          <input
            className={chatClass("", chatLayout.uploadInput)}
            aria-label="Attach files"
            type="file"
            multiple
            onChange={({ currentTarget }) => {
              attach([...(currentTarget.files ?? [])]);
              currentTarget.value = "";
            }}
          />
        </label>
        <textarea
          ref={field}
          aria-label={prompt}
          aria-autocomplete="list"
          {...(suggested.length > 0 && {
            "aria-controls": "room-people",
            "aria-activedescendant": `room-person-${chosen}`,
          })}
          placeholder={prompt}
          value={text}
          maxLength={
            ROOM_MESSAGE_MAX_LENGTH -
            (props.passage ? withQuote(props.passage, "").length : 0)
          }
          rows={1}
          className={chatClass("", chatLayout.input)}
          onChange={({ target }) => {
            setTyping(Boolean(target.value));
            change(target.value);
            suggest(target.value, target.selectionStart);
          }}
          onBlur={() => setSuggested([])}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            const pasted = [...event.clipboardData.files];
            if (pasted.length === 0) return;
            event.preventDefault();
            attach(pasted);
          }}
        />
        <Button
          type="submit"
          size="icon"
          variant="ghost"
          xstyle={chatLayout.phoneSend}
          aria-label="Send message"
          disabled={
            props.browsing ||
            (Boolean(props.thread) && files.length > 0) ||
            (!text.trim() && files.length === 0)
          }
        >
          <span className={chatClass("", chatLayout.sendSurface)}>
            <StudioPhoneIcon name="send" />
          </span>
        </Button>
      </form>
    </div>
  );
}
