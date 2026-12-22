# Plan: Team Rooms in Studio

## Status

Accepted. Phase 1 is built: the brain keeps to the level of the place it answers in. The base is live on smoke and rizom-team: a Matrix account per person, the brain's device on it, a ready chat with the brain, and encrypted delivery (`plugins/matrix-server/README.md`).

## Where this ends up

Studio is where a team talks, wherever each person happens to be.

- **One place for every conversation.** Rooms, direct messages and chats with the brain are together in Studio's Chat.
- **Nobody has to move.** Someone writing from Element, Slack or Discord is in the same room as someone in Studio, under their own name.
- **The brain is a colleague in the room.** It answers when mentioned and never says more than the room may know.
- **Talk and work are one thing.** A draft is discussed beside the draft; a decision becomes a note that remembers its conversation.
- **It stays with the team.** What was said and decided remains in the team's brain, also after it leaves Slack or Discord.
- **Teams meet as equals.** Two organizations share a room, each with its own brain and memory, and nobody owns the middle.

## The shape

**Matrix carries conversations between people. The brain's own store is its memory. A2A stays for one brain asking another.** Studio gets no group chat of its own.

- **A room is a Matrix room** on the brain's homeserver. It is encrypted, invitation only, and readable from the moment someone is invited.
- **Studio reads and writes through the device the brain already has on each person's account** (`plugins/matrix-server/src/person-keys.ts`). What a person types in Studio is sent as them. The browser holds no keys and is not one more device to verify.
- **Studio's rooms do not know about Matrix.** A room, its members and its messages are a contract in `shared/contracts`; matrix-server answers it. Slack and Discord join behind the same contract.
- **The conversation store keeps what the brain takes part in,** as today. It is no second copy of rooms the brain is not in.

### Chats with the brain

Chat holds rooms, direct messages, and a person's chats with the brain:

- **Sessions stay:** one per topic, with their drafts, approvals, search and archive. Existing ones stay too.
- **Messages** is the one continuous chat with the brain that a person also has in Element. They read and continue it in either place. Sessions do not appear in Element.
- **Every session says who can see it:** just me, the team, certain people, or a group. Those people read it and continue it under their own names. A new session is "just me"; a team can make "the team" its default.
- **A shared session is a small room about one topic with the brain in it,** and is built as one. Before sharing, the person sees which answers the new readers may not see, and those are held back.
- **Until then, admins see everyone's sessions,** as today (`interfaces/web-chat/src/conversation-access.ts`): that is oversight without anyone being told, not sharing. It ends in the phase that brings sharing. Old sessions without an owner stay visible to admins.

### Groups and rooms

A people group (#1814) says who; a room is where.

- **A group can have a room,** switched on for the group. Its members are the group's members, live: joining or leaving the group does the same in the room. _Everyone_ is the group of all active people.
- **A room needs no group.** A few people open one about a topic without an admin; if it lasts, it can become a group's room.
- **The room knows what the group knows.** There the brain may also use records shared with that group.
- **Someone who joins a group later** reads the records already shared with it, past decisions included, but not the room's earlier messages.

### What the brain may say in a room

Built for Discord, Slack and Matrix ([Interface Setup](../interface-setup.md#what-the-brain-shows-in-a-shared-place)). Rooms in Studio and shared sessions pass the same `audience` with each turn.

1. A shared place has a level: the lowest among the people in it. Anyone the brain does not know counts as public. In a Matrix room it follows from the members, invited ones included.
2. The brain answers with the lower of the asker's level and the place's. Restricted content is never used in a shared place, only in a direct message.
3. Where the brain cannot see who can read a channel, an admin sets its level. Until then, the configured team spaces count as shared and every other channel as public.
4. Someone who may see more than the place is told that here the brain keeps to what everyone may see, and that they can ask in a direct message. It never says whether there is more, also when asked straight out: that alone would give something away.
5. Inviting someone with a lower level lowers the room from then on. They cannot read what came before, because a room is readable only from the invitation. The brain sets that in its own rooms and in every private room where it has the rights; Studio's rooms are created that way.

### Who is in the room

- The brain is a visible member. A new room has it by default; whoever makes the room can leave it out, and any member can see which it is.
- A room without the brain feeds no memory and no search. The page says plainly that whoever runs the homeserver holds people's keys and could still read it.
- Decisions and action items picked up in a group's room are shared with that group and nobody else; in _Everyone_, with the team. A room without a group feeds no pickup: visibility knows levels, and what was decided there would reach people who were not in it.

### Slack and Discord as doors

The brain is already in those channels through `@brains/chat`, so it relays between a channel and a room itself. A separate bridge would add a second bot and a second service to run.

|             | Into the room                                                                                           | Out to the channel                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Slack**   | as the person, when their Slack account is connected to them; otherwise named, and marked as from Slack | as the person, with their own Slack authorization (`chat:write` on a user token)                  |
| **Discord** | the same                                                                                                | under their name through a webhook; a reply or mention there does not reach their Discord account |

**Their rules.** Slack's API terms (effective October 10, 2025) forbid persistent copies for apps offered to other organizations, and do not clearly settle it for an app a team makes for its own workspace. So each team uses its own Slack app, never one shared by all brains. Discord's developer policy still has to be read before that door is built.

## Phases

Each phase is used by the Rizom team before the next begins.

### 1. The brain keeps to the room's level (built)

The rule above, in every shared place the brain is in now.

### 2. One team room in Studio

_Everyone_ exists from the start, holds each active person and the brain, and follows the People page. In Chat a person reads and writes in it, replies, shares files, mentions the brain and sees what is new, alongside people in Element.

**The devices need a store on disk, and less work per message.** Twenty people's devices in five encrypted rooms were measured on two cores, with the setup of today (matrix-js-sdk, crypto in memory) and with `@matrix-org/matrix-sdk-crypto-nodejs` and an encrypted store on disk per person:

| Twenty people                          | Today                                            | Native, on disk |
| -------------------------------------- | ------------------------------------------------ | --------------- |
| Processor at a message every 2 s       | 67% of a core                                    | 3%              |
| From sent to readable, median          | 1.1 s                                            | 27 ms           |
| Memory of the process                  | 150 MB                                           | 65–79 MB        |
| Messages sent while the brain was down | lost, unless another app of that person has them | all readable    |

Losing messages at every deploy rules today's setup out for a room people rely on. The measured library is not the answer either: version 0.8.0 has no emoji verification, cannot take in keys from an existing backup, and fetches its binary in an install script that the brain image does not run. Two routes are being tested: the library in use today with a lasting store and our own small sync loop, and a separate process beside the brain that holds the devices. Whichever it is:

- Emoji verification, the recovery key, and backup of new keys keep working, and messages from before the change stay readable.
- Every device stays the same across restarts and stays awake. No device reads for someone else: that would pass over who joined when, and the bot cannot read rooms it is not in.
- The stores hold keys: sealed on disk, and part of the backup and restore of the brain.
- Proven before building on it: it runs inside the brain image, its store survives a crash in the middle of a write, and it holds for a day on smoke.

Tests first: a message written in Studio reaches Element as that person, and the other way around; a suspended person loses the room; someone whose keys another app holds is asked for their recovery key instead of seeing an empty room; a restart loses and repeats nothing.

**Done when** the team talks here for two weeks without wanting to go elsewhere, or we know what is missing.

### 3. Every conversation in one place

More rooms, with or without the brain, direct messages, and a room for a group. Messages, the chat from Element, appears in Studio. Sessions can be shared, and admins no longer see the ones that are not.

Tests first: an admin cannot open or continue another person's unshared session; sharing holds back an answer drawn from restricted content and says so; ending the sharing closes it for the others at once; a message sent to the brain in Element can be continued in Studio and the other way around; someone removed from a group is out of its room and of what the room decided; a decision from a group's room is not visible to a team member outside the group.

### 4. Talk beside the work

A conversation opens beside the entry it is about. Selected messages become a note that links back. The brain tells someone what they missed.

### 5. The doors

Slack, then Discord. A channel is connected to a room by an admin.

### 6. Between teams

People from another team join from their own brain. This includes accepting an invitation through their own brain, phase 3 of [cross-brain-sign-in.md](./cross-brain-sign-in.md). Each brain in the room keeps to the room's level by its own rules, and remembers for its own team only.

## What this asks of the homeserver

Once a team talks here, losing the homeserver means losing its conversations. Before phase 3, it is part of the backup and the restore trial of [brain-backup-and-recovery.md](./brain-backup-and-recovery.md), and its outage raises an alert.

## Not in this plan

- Voice and video calls.
- Public channels for large communities.
- Taking over existing Slack or Discord history.
