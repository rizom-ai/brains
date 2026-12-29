import type {
  DoorAnswer,
  DoorChannel,
  DoorMessage,
  DoorOpenAnswer,
  DoorPlace,
  DoorReadRequest,
  DoorWords,
  DoorWriteRequest,
  DoorWritten,
  RoomFile,
} from "@brains/contracts";

const EXCERPT_LENGTH = 80;

type Written = Promise<DoorAnswer<{ messageIds: string[] }>>;

/** What a chat app's bot does for whoever carries the rooms. */
export interface ChannelDoor {
  channels(): Promise<DoorChannel[]>;
  open(place: DoorPlace): Promise<DoorOpenAnswer>;
  read(
    input: DoorReadRequest,
  ): Promise<DoorAnswer<{ messages: DoorMessage[] }>>;
  find(
    input: DoorPlace & { messageId: string },
  ): Promise<DoorAnswer<{ message?: DoorMessage | undefined }>>;
  file(
    input: DoorPlace & { messageId: string; fileId: string },
  ): Promise<DoorAnswer<{ file?: RoomFile | undefined }>>;
  write(input: DoorWriteRequest): Promise<DoorAnswer<DoorWritten>>;
  edit(input: DoorPlace & DoorWords & { messageIds: string[] }): Written;
  delete(
    input: DoorPlace & { as?: string | undefined; messageIds: string[] },
  ): Written;
}

/** The beginning of a text on one line, without what an app would format. */
export function excerpt(text: string): string {
  const line = text.replace(/\s+/g, " ").replace(/[[\]()<>*_`~|\\]/g, "");
  const characters = [...line];
  return characters.length > EXCERPT_LENGTH
    ? `${characters.slice(0, EXCERPT_LENGTH).join("")}…`
    : line;
}

/** Put a mark in the place of each name the text mentions. */
export function withMentions(
  text: string,
  mentions: DoorWords["mentions"],
  mark: (id: string) => string = (id) => `<@${id}>`,
): string {
  return [...mentions]
    .sort((a, b) => b.name.length - a.name.length)
    .reduce(
      (said, one) => said.replaceAll(`@${one.name}`, () => mark(one.id)),
      text,
    );
}

/**
 * One after the other, from where it was left. What was sent stays sent when
 * a later part fails, and whoever asked is told that there is more.
 */
export async function sendParts(
  texts: string[],
  send: (text: string, isFirst: boolean) => Promise<string>,
  sent = 0,
): Promise<DoorWritten> {
  const left = texts.slice(sent);
  return left.reduce<Promise<DoorWritten>>(
    async (before, text, index) => {
      const { messageIds } = await before;
      if (messageIds.length < index) return before;
      try {
        const id = await send(text, sent + index === 0);
        return {
          messageIds: [...messageIds, id],
          isAll: index === left.length - 1,
        };
      } catch (error) {
        if (index === 0) throw error;
        return { messageIds, isAll: false };
      }
    },
    Promise.resolve({ messageIds: [], isAll: left.length === 0 }),
  );
}
