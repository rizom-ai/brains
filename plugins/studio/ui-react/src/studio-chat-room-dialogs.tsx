/** @jsxImportSource react */
import type { ReactElement } from "react";
import { NewConversation } from "./new-conversation";
import { AnswerInvitation } from "./room-invitation";
import { useStudioApi } from "./studio-api-context";
import type { ChatRooms } from "./use-chat-rooms";

/** Starting a conversation, and answering another team's invitation to one. */
export function ChatRoomDialogs(props: {
  rooms: ChatRooms;
  showRoom: (id: string, messageId?: string) => void;
  navigateToSession: (conversationId?: string) => void;
}): ReactElement {
  const { showRoom, navigateToSession } = props;
  const {
    roomsQuery,
    rooms,
    team,
    teams,
    you,
    brainName,
    isStarting,
    setStarting,
    invitation,
    setInvitation,
  } = props.rooms;
  const api = useStudioApi();
  return (
    <>
      {isStarting && (
        <NewConversation
          people={team}
          teams={teams}
          brainName={brainName}
          open={async (input) => {
            const { roomId, unreached } = await api.rooms.openRoom(input);
            // Listed first, or the page would say it is not theirs.
            await roomsQuery.refetch();
            showRoom(roomId);
            return unreached;
          }}
          onAskBrain={() => {
            setStarting(false);
            navigateToSession();
          }}
          onClose={() => setStarting(false)}
        />
      )}
      {invitation && (
        <AnswerInvitation
          invitation={invitation}
          team={[...you, ...team]}
          brainName={brainName}
          readsElsewhere={rooms.some(
            ({ access }) => access === "keys-elsewhere",
          )}
          onAnswer={async (people) => {
            const { roomId } = invitation;
            await api.rooms.answerRoomInvitation({ roomId, people });
            await roomsQuery.refetch();
            if (you.some(({ id }) => people.includes(id))) showRoom(roomId);
          }}
          onClose={() => setInvitation(undefined)}
        />
      )}
    </>
  );
}
