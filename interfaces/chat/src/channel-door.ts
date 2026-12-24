import type {
  DoorAnswer,
  DoorChannel,
  DoorMessage,
  DoorOpenAnswer,
  DoorPlace,
  DoorReadRequest,
  DoorWords,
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
  write(
    input: DoorPlace & DoorWords & { file?: RoomFile | undefined },
  ): Written;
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

/** Put the app's own mark in the place of each name the text mentions. */
export function withMentions(
  text: string,
  mentions: DoorWords["mentions"],
): string {
  return [...mentions]
    .sort((a, b) => b.name.length - a.name.length)
    .reduce(
      (said, one) => said.replaceAll(`@${one.name}`, () => `<@${one.id}>`),
      text,
    );
}

/**
 * One after the other. What was sent stays sent when a later part fails:
 * saying it all again would say the first part twice.
 */
export async function sendParts(
  texts: string[],
  send: (text: string, isFirst: boolean) => Promise<string>,
): Promise<string[]> {
  return texts.reduce<Promise<string[]>>(async (before, text, index) => {
    const sent = await before;
    if (sent.length < index) return sent;
    try {
      return [...sent, await send(text, index === 0)];
    } catch (error) {
      if (index === 0) throw error;
      return sent;
    }
  }, Promise.resolve([]));
}
