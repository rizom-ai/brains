import type { RoomPerson } from "@brains/contracts";

export function viewOf(person: TeamPerson, asker?: TeamPerson): RoomPerson {
  const { userId, name, accounts } = person;
  return {
    id: accounts[0] ?? userId,
    name,
    ...(person.userId === asker?.userId && { is: "you" as const }),
  };
}

/** Neither the one who asks nor this brain. */
export const isOther: (person: RoomPerson) => boolean = ({ is }) =>
  is !== "you" && is !== "brain";

/** Someone on the team who has a Matrix account. */
export interface TeamPerson {
  userId: string;
  name: string;
  /** All their Matrix ids. The first names them in what Studio is told. */
  accounts: string[];
  /** What they may read of the brain. */
  level: "trusted" | "admin";
}
