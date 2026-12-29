import type { RoomInvitation, RoomPerson } from "@brains/contracts";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import { readRooms } from "./room-focus";
import { useStudioApi } from "./studio-api-context";

type RoomsRead = Awaited<ReturnType<typeof readRooms>>;

export interface ChatRooms {
  roomsQuery: UseQueryResult<RoomsRead, Error>;
  rooms: RoomsRead["rooms"];
  /** The others on the team, and the other teams that can be invited. */
  team: NonNullable<RoomsRead["people"]>;
  teams: NonNullable<RoomsRead["teams"]>;
  /** The reader, as the rooms name them; empty while no room does. */
  you: RoomPerson[];
  brainName: string;
  /** Whether there is anyone but the brain to start a conversation with. */
  canStartMore: boolean;
  isStarting: boolean;
  setStarting: (isStarting: boolean) => void;
  /** Another team's invitation being answered. */
  invitation: RoomInvitation | undefined;
  setInvitation: (invitation: RoomInvitation | undefined) => void;
}

/** The rooms beside the chats, who is in them, and which dialog about them is open. */
export function useChatRooms(principal: string | undefined): ChatRooms {
  const api = useStudioApi();
  const roomsQuery = useQuery({
    queryKey: ["studio", "rooms", principal],
    queryFn: () => readRooms(api.rooms),
    gcTime: 0,
    // Until a room is ready it is asked for sooner; people come and go.
    refetchInterval: ({ state }) =>
      state.data?.rooms.some(({ access }) => access === "starting")
        ? 5_000
        : 15_000,
  });
  const rooms = roomsQuery.data?.rooms ?? [];
  const team = roomsQuery.data?.people ?? [];
  const teams = roomsQuery.data?.teams ?? [];
  const [invitation, setInvitation] = useState<RoomInvitation>();
  const canStartMore = team.length + teams.length > 0;
  const [isStarting, setStarting] = useState(false);
  const everybody = rooms.flatMap(({ people }) => people);
  const you = everybody.filter(({ is }) => is === "you").slice(0, 1);
  const brainName =
    everybody.find(({ is }) => is === "brain")?.name ?? "The brain";
  return {
    roomsQuery,
    rooms,
    team,
    teams,
    you,
    brainName,
    canStartMore,
    isStarting,
    setStarting,
    invitation,
    setInvitation,
  };
}
