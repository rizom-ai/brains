/** @jsxImportSource react */
import type { RoomPerson } from "@brains/contracts";
import type { ReactElement, ReactNode } from "react";
import { Face } from "./room-face";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** One line to choose: once and for all, or on and off. */
export function Choice(props: {
  face?: ReactNode;
  title: string;
  note?: string | undefined;
  /** Absent for what is chosen by clicking it. */
  checked?: boolean | undefined;
  /** One of several that exclude each other. */
  isRadio?: boolean | undefined;
  disabled?: boolean | undefined;
  onChoose: () => void;
}): ReactElement {
  const { checked } = props;
  return (
    <button
      type="button"
      {...(checked !== undefined && {
        role: props.isRadio ? "radio" : "checkbox",
        "aria-checked": checked,
      })}
      disabled={props.disabled}
      className={chatClass(
        "",
        roomStyles.choice,
        checked === true && roomStyles.chosen,
        !props.face && roomStyles.faceless,
      )}
      onClick={props.onChoose}
    >
      {props.face}
      <span className={chatClass("", roomStyles.rowCopy)}>
        <strong className={chatClass("", chatLayout.sessionTitle)}>
          {props.title}
        </strong>
        {props.note && (
          <small className={chatClass("", chatLayout.sessionNote)}>
            {props.note}
          </small>
        )}
      </span>
      {checked === true && <span aria-hidden="true">✓</span>}
    </button>
  );
}

export function PeoplePicker(props: {
  people: RoomPerson[];
  chosen: readonly string[];
  onChange: (chosen: string[]) => void;
}): ReactElement {
  const { people, chosen, onChange } = props;
  return (
    <div
      role="group"
      aria-label="People"
      className={chatClass("", roomStyles.choices)}
    >
      {people.map((person) => {
        const isChosen = chosen.includes(person.id);
        return (
          <Choice
            key={person.id}
            face={<Face person={person} />}
            title={person.name}
            checked={isChosen}
            onChoose={() =>
              onChange(
                isChosen
                  ? chosen.filter((id) => id !== person.id)
                  : [...chosen, person.id],
              )
            }
          />
        );
      })}
    </div>
  );
}
