/** @jsxImportSource react */
import type { RoomTeam } from "@brains/contracts";
import type { ReactElement } from "react";
import { Choice } from "./people-picker";
import { Face } from "./room-face";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** The teams whose brain this one trusts, and what inviting them means. */
export function TeamPicker(props: {
  teams: RoomTeam[];
  chosen: readonly string[];
  onChange: (chosen: string[]) => void;
}): ReactElement | null {
  const { teams, chosen, onChange } = props;
  if (teams.length === 0) return null;
  const names = teams
    .filter(({ id }) => chosen.includes(id))
    .map(({ name }) => name)
    .join(" and ");
  return (
    <>
      <span className={chatClass("", roomStyles.field)}>
        A team you work with
      </span>
      <div
        role="group"
        aria-label="Teams"
        className={chatClass("", roomStyles.choices)}
      >
        {teams.map(({ id, name }) => {
          const isChosen = chosen.includes(id);
          return (
            <Choice
              key={id}
              face={<Face person={{ id, name, team: id, is: "their-brain" }} />}
              title={name}
              note={`Your brain trusts theirs, at ${id}`}
              checked={isChosen}
              onChoose={() =>
                onChange(
                  isChosen
                    ? chosen.filter((one) => one !== id)
                    : [...chosen, id],
                )
              }
            />
          );
        })}
      </div>
      {names && (
        <ul className={chatClass("", roomStyles.points)}>
          <li>{names} will choose who takes part for them.</li>
          <li>
            Every team’s brain is there. Yours says only what all of you may
            see.
          </li>
          <li>
            Each team can read what is said here in its own Studio, also after
            it leaves the room.
          </li>
        </ul>
      )}
    </>
  );
}

export function unreachedText(teams: RoomTeam[], unreached: string[]): string {
  const names = unreached.map(
    (id) => teams.find((team) => team.id === id)?.name ?? id,
  );
  return `The brain of ${names.join(" and ")} could not be reached, so they are not invited yet. Invite them again from Who is here.`;
}
