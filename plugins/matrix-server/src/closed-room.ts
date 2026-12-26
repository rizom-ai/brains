/** What turns encryption on in a room. Matrix cannot turn it off again. */
export const ENCRYPTED_ROOM: { algorithm: string } = {
  algorithm: "m.megolm.v1.aes-sha2",
};

/**
 * How every room the brain makes begins: encrypted, by invitation, and
 * readable from the invitation on. Explicit, so a homeserver default cannot
 * open or widen a room.
 */
export const CLOSED_ROOM_STATE: readonly {
  type: string;
  state_key: "";
  content: Record<string, string>;
}[] = [
  {
    type: "m.room.encryption",
    state_key: "",
    content: ENCRYPTED_ROOM,
  },
  {
    type: "m.room.join_rules",
    state_key: "",
    content: { join_rule: "invite" },
  },
  {
    type: "m.room.history_visibility",
    state_key: "",
    content: { history_visibility: "invited" },
  },
  {
    type: "m.room.guest_access",
    state_key: "",
    content: { guest_access: "forbidden" },
  },
];
