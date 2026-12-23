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
    content: { algorithm: "m.megolm.v1.aes-sha2" },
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
