import { expect, spyOn, test } from "bun:test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { defineEntity, defineEntityPackage, z } from "@brains/sdk/entities";
import { studioRoomPath } from "../src/chat-workspace";
import { roomNotes } from "../src/room-notes";
import { studioContextOn } from "./studio-plugins";

/** A note read as its body, named by its first line, as an untitled one is. */
const note = defineEntity({
  type: "note",
  purpose: "A note read as its body.",
  metadata: z.object({ title: z.string().optional() }),
  displayTitle: ({ content }) => content.split("\n")[0],
});

test("a room's note is named by its body, whatever the body opens with", async () => {
  const shell = createMockShell();
  await registerAll(
    shell,
    instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "notes", entities: [note] }),
      {},
      { name: "@fixture/notes", version: "0.1.0" },
    ),
  );
  spyOn(shell.getEntityRegistry(), "isGroupingContributor").mockReturnValue(
    true,
  );
  await shell.getEntityService().createEntity({
    entity: {
      entityType: "note",
      id: "lanterns",
      visibility: "shared",
      metadata: {},
      content: `---\nkey: value\n---\n\n> **Harbor**, [Noor](${studioRoomPath("room-1")}&at=1)`,
    },
  });

  const notes = await roomNotes(
    await studioContextOn(shell),
    { visibilityScope: "shared" },
    { roomId: "room-1", name: "Harbor", routePath: "/studio" },
  );

  expect(notes).toMatchObject([{ id: "lanterns", title: "---" }]);
});
