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
- **Studio reads and writes through the device the brain already has on each person's account** (`plugins/matrix-server/src/devices/`). What a person types in Studio is sent as them. The browser holds no keys and is not one more device to verify.
- **Studio's rooms do not know about Matrix.** A room, its members and its messages are a contract in `shared/contracts`; matrix-server answers it. Slack and Discord join behind the same contract.
- **The conversation store keeps what the brain takes part in,** as today. It is no second copy of rooms the brain is not in.

### Chats with the brain

Chat holds rooms, direct messages, and a person's chats with the brain:

- **Sessions stay:** one per topic, with their drafts, approvals, search and archive. Existing ones stay too.
- **Messages** is the one continuous chat with the brain that a person also has in Element. They read and continue it in either place. Sessions do not appear in Element.
- **Every session says who can see it:** just me, the team, certain people, or a group. Those people read it and continue it under their own names. A new session is "just me". Making "the team" a team's default is not built.
- **A shared session is a small room about one topic with the brain in it,** and is built as one. Before sharing, the person sees which answers the new readers may not see, and those are held back.
- **Admins see what anyone sees:** their own sessions and what was shared with them. Old sessions without an owner stay visible to admins.

### Groups and rooms

A people group (#1814) says who; a room is where.

- **A group can have a room,** switched on for the group. Its members are the group's members, live: joining or leaving the group does the same in the room. _Everyone_ is the group of all active Trusted and Admin people; a Public account is an outsider's.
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
- Decisions and action items picked up in a group's room are shared with that group and nobody else; in _Everyone_, with the team. A room without a group feeds no pickup: visibility knows levels, and what was decided there would reach people who were not in it. A room about an entry is read for one thing, in a brain set to: proposing comments on that entry to the people in the room ([entry-comments.md](./entry-comments.md)).

### Slack and Discord as doors

The brain is already in those channels through `@brains/chat`, so it relays between a channel and a room itself. A separate bridge would add a second bot and a second service to run.

|             | Into the room                                                                                           | Out to the channel                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Slack**   | as the person, when their Slack account is connected to them; otherwise named, and marked as from Slack | under their name through the team's own Slack app (`chat:write.customize`); an answer goes into its thread |
| **Discord** | the same                                                                                                | under their name through a webhook; a reply or mention there does not reach their Discord account          |

**Their rules.** Slack's API terms (effective October 10, 2025) forbid persistent copies for apps offered to other organizations, and do not clearly settle it for an app a team makes for its own workspace. So each team uses its own Slack app, never one shared by all brains. Discord's Developer Terms and Developer Policy (both effective July 8, 2024) don't mention relaying to another chat. What a bot collects may be kept as long as the app's stated function needs it, on these conditions:

- It is updated or deleted when the person who wrote it, or Discord, asks.
- It is encrypted at rest.
- A privacy policy says what is kept, who gets it and how to have it deleted.
- It goes to no third party, except a service provider that agreed in writing to use it only for this, or where the person asks for it. So it stays out of rooms shared with another team.
- No model is trained on it. Answering from it is not mentioned.
- It is deleted once the team stops using the bot.

They are the team's own words, so on the last point the team decides, with the rule in view, and nothing is deleted by itself. Every message from Discord is marked as such, which makes deleting one person's, or all of them, possible.

## Phases

Each phase is used by the Rizom team before the next begins.

### 1. The brain keeps to the room's level (built)

The rule above, in every shared place the brain is in now.

### 2. One team room in Studio

_Everyone_ exists from the start, holds each active Trusted and Admin person and the brain, and follows the People page. In Chat a person reads and writes in it, replies, shares files, mentions the brain and sees what is new, alongside people in Element.

**The room is built** (`plugins/matrix-server/README.md`, _The team's room_): people in Element are in it. **Studio's Chat reads and writes in it** through each person's own device, with new messages arriving live. People reply, mention each other and the brain, and see what is new; how far someone read is Matrix's own mark, shared with Element. They send files and open them, up to what the homeserver takes.

**The devices are built** (`plugins/matrix-server/README.md`, _People's devices_). They have a store on disk and run in a process of their own beside the brain, which a room in Studio sends, reads and follows through. Two routes were tried with twenty people's devices in one encrypted room, on two cores shared with the homeserver:

| Twenty people, a message every 2 s     | matrix-js-sdk, as before                         | Its crypto library, our store | mautrix-go   |
| -------------------------------------- | ------------------------------------------------ | ----------------------------- | ------------ |
| Processor                              | 62.5% of a core                                  | 5.0%                          | 2.1%         |
| From sent to readable, median          | 1.4 s                                            | 52 ms                         | 35 ms        |
| Memory of the process                  | 146 MB                                           | 155 MB                        | 79 MB        |
| Messages sent while the brain was down | lost, unless another app of that person has them | all readable                  | all readable |

The choice is `@matrix-org/matrix-sdk-crypto-wasm`, the library matrix-js-sdk uses, with our own small sync loop and a store in SQLite. It is fast enough, already in the brain image, and what Element runs too. mautrix-go is lighter, but would add a second language and a build per processor type to every release. The Node build of the same library was ruled out earlier: no emoji verification, and no way to take in keys from a backup.

What the trials taught holds from here on:

- One call to the library is one transaction, on disk before the homeserver hears of it. Without that, a crash at 3 of 20 points lost a message; with it, none in 600 random kills or at any point of the sweep. `bun run crash-sweep` in `plugins/matrix-server` repeats the sweep, at each upgrade of the library.
- Every device stays the same across restarts and stays awake. No device reads for someone else: that would pass over who joined when, and the bot cannot read rooms it is not in.
- The stores are not part of the brain's backup. An old store would use keys again that were already given out, so a copy that is put back is refused, and the person gets a new device from their recovery key and key backup.
- Older room keys come in behind the running device, 50 at a time. Of 50,000 keys, the longest hold-up is 18 ms with 237 MB of memory; taken in at once, it was 7.6 s and 1.9 GB.
- A crash of the library ends the process for everyone. The person whose data it was at work on is held back for a minute, and gets a new device the second time, so the others keep running.

The built brain was then run against the same homeserver and Element Web, with twenty people in the real process: 4.5% of a core and 32 ms at a message every 2 s, 143 MB. An account made by the release before needed no approval and kept its old messages, and nothing was lost when the process or the whole brain was killed.

Tests first: a message written in Studio reaches Element as that person, and the other way around; a suspended person loses the room; someone whose keys another app holds is asked for their recovery key instead of seeing an empty room; a restart loses and repeats nothing.

**Done when** the team talks here for two weeks without wanting to go elsewhere, or we know what is missing.

### 3. Every conversation in one place

More rooms, with or without the brain, direct messages, and a room for a group. Messages, the chat from Element, appears in Studio. Sessions can be shared, and admins no longer see the ones that are not. Mockup: [team-rooms-chat-mockup.html](./team-rooms-chat-mockup.html).

**More rooms, direct messages and the chat from Element are built** (`plugins/matrix-server/README.md`, _More rooms and direct messages_). **A group's room is built** too (_A group's room_ there): it follows who is in the group. There the brain also reads what is shared with the group, and what is decided there is kept for the group alone. **Sessions are shared** from the button beside their title (`interfaces/web-chat/README.md`, _Shared chats_). With this the phase is complete.

Tests first: an admin cannot open or continue another person's unshared session; sharing holds back an answer drawn from restricted content and says so; ending the sharing closes it for the others at once; a message sent to the brain in Element can be continued in Studio and the other way around; someone removed from a group is out of its room and of what the room decided; a decision from a group's room is not visible to a team member outside the group.

### 4. Talk beside the work

A conversation opens beside the entry it is about. Selected messages become a note that links back. The brain tells someone what they missed.

**Messages become a note** (`plugins/matrix-server/README.md`, _A note from a room_). **The brain tells what someone missed** (_What someone missed_ there). **A conversation beside the entry it is about** starts from Ask (_A room about an entry_ there), after the mockup [team-rooms-beside-mockup.html](./team-rooms-beside-mockup.html). That completes this phase.

### 5. The doors

Discord, then Slack: the Rizom team already uses Discord, and no fleet brain has Slack. Both use the same way of connecting, relaying and removing. Mockup: [team-rooms-discord-mockup.html](./team-rooms-discord-mockup.html).

**Both are built** (`plugins/matrix-server/README.md`, _A channel of another chat app_), Slack only tried against a stand-in. What was found on the way: reactions and Discord threads do not go over, Slack threads do, and the connection also stops when someone from outside the team enters the room. Nobody has to authorize anything on Slack themselves: the team's app posts under their names. Slack says itself when another organization reads a channel, and then it cannot be connected.

**Connecting.** An admin who is in a room connects a channel to it, from _Who is here_. It is a channel the brain's bot is already in and that is marked as the team's (_Team channel IDs_ under Connections); the admin confirms that only the team can read it. A channel guests can read cannot be connected. The brain has to be in the room, a channel belongs to one room, and a direct message or a room about an entry takes none. The channel is told what is kept and how to have it removed.

**Relaying.** New messages go both ways, with replies, files, edits and deletions; earlier ones stay where they are. What came from one side is never sent back to it. The brain answers once, in the room, and that answer goes to the channel. The head of the room and the line above the message box say that the channel reads along. If either side cannot be reached, its messages follow later, in order and once.

**Removing.** An admin removes what one person wrote on Discord: from the room, and from what the brain remembers of it. Notes made from it stay until someone decides about them. A person can ask the brain for it in the channel, which tells the admins. Disconnecting asks whether to keep or delete what came from Discord.

Tests first: a message goes over once in each direction and never comes back; a restart between receiving and sending loses and repeats nothing; an edit or deletion on Discord does the same in the room; a channel that is no longer marked as the team's stops at once, and the room's members are told; someone whose Discord account is not linked is shown by their Discord name, and may do in the room what they may do in that channel; removing one person's messages also takes them out of the brain's memory and search; disconnecting with _Delete_ leaves nothing that came from Discord, and with _Keep_ everything.

**People who are only on Discord.** Each gets an account on the homeserver that the brain alone holds, named like _ines.m (Discord)_, with a password derived from the homeserver's own secret and kept nowhere, and a device like those of the team. Tried on Tuwunel 2.0.0 with Element Web: their messages are encrypted, appear under their own name, and arrive once when sent twice. These accounts are no people of the brain: they get no sign-in and no place on the People page, and are in a room only through its channel. What someone may ask of the brain is what they may ask in that channel: connecting it gives nobody more rights, or fewer. The brain must not count them as strangers when it decides what it may say there, since the admin has confirmed who reads the channel.

### 6. Between teams

People from another team join from their own brain. Each brain in the room keeps to the room's level by its own rules, and remembers for its own team only. Mockup: [team-rooms-between-teams-mockup.html](./team-rooms-between-teams-mockup.html), which is how it is built (`plugins/matrix-server/README.md`, _A room with another team_). Tried live with two brains and two homeservers. Someone invited to a brain itself can come in through their own too (`shell/auth-service/README.md`).

## What this asks of the homeserver

Once a team talks here, losing the homeserver means losing its conversations.

**Built:** the backup before each deploy holds its database and the files people sent, a deploy script puts it back, and the brain's health says when it does not answer. In a trial with Tuwunel 2.0.0, the database was destroyed under a running brain and put back in a second. In Studio, people read their history and files and talked on without a new sign-in, and the brain answered; only what was said after the backup was gone.

**Open:** these backups are on the same server. A copy elsewhere, and an alert that reaches someone when a server stops answering, are part of [brain-backup-and-recovery.md](./brain-backup-and-recovery.md) for the whole brain.

## Not in this plan

- Voice and video calls.
- Public channels for large communities.
- Taking over existing Slack or Discord history.
