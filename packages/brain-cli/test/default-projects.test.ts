import { expect, it } from "bun:test";
import { createTestDirectory } from "@brains/test-utils";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";

const boardYaml = (key: string): string =>
  fullPresetYaml +
  `  action-board:\n    projectGrouping: ${key}\nadd: [action-board]\n`;

it.each(["projects", "initiatives"])(
  "Chat boots with %s without seeding admin content",
  async (key) => {
    const directory = await createTestDirectory();
    const yaml = key === "projects" ? fullPresetYaml : boardYaml(key);
    const app = createFullPresetApp(directory.dir, yaml);
    try {
      await app.migrate();
      await app.initialize(
        { mode: "startup-check" },
        { migrationsCompleted: true },
      );
      expect(await Bun.file(`${directory.dir}/auth/auth.db`).exists()).toBe(
        true,
      );
      const shell = app.getShell();
      const service = shell.getEntityService();
      await service.ensureGroupingsReady();
      const groups = shell.getEntityRegistry().getGroupings();
      const project = groups.find((g) => g.key === key);
      expect(project).toMatchObject({ field: key, multiple: true });
      expect(project?.types).toContain("action-item");
      expect(project?.types).toContain("note");
      for (const entityType of ["review", "assignment", "milestone"]) {
        expect(project?.types).toContain(entityType);
        expect(await service.countEntities({ entityType })).toBe(0);
      }
      if (key !== "projects")
        expect(groups.some((g) => g.key === "projects")).toBe(false);
      expect(
        await service.countEntities({ entityType: "grouping-definitions" }),
      ).toBe(0);
      expect(await service.countEntities({ entityType: "project" })).toBe(0);
    } finally {
      await app.stop();
      await directory.cleanup();
    }
  },
  30000,
);

it.each([
  ["projects", "without a Board", fullPresetYaml],
  ["projects", "with a Board", boardYaml("projects")],
  ["initiatives", "with a Board", boardYaml("initiatives")],
])(
  "keeps a card in its %s when the worker imports its file, %s",
  async (key, _board, yaml) => {
    const directory = await createTestDirectory();
    const app = createFullPresetApp(directory.dir, yaml);
    try {
      await app.migrate();
      await app.initialize(undefined, {
        migrationsCompleted: true,
        processRole: "worker",
      });
      const service = app.getShell().getEntityService();
      await service.createEntityFromMarkdown({
        input: {
          id: "order-lanterns",
          entityType: "action-item",
          markdown: `---\norigin: board\ncapturedAt: '2026-11-01T09:00:00.000Z'\nstatus: open\n${key}:\n  - Lantern evening\nvisibility: shared\n---\n# Action item: Order lanterns\n\nForty of them.\n`,
        },
      });
      const members = await service.queryGroupingMembers({
        grouping: key,
        value: "Lantern evening",
        entityTypes: ["action-item"],
        visibilityScope: "shared",
        offset: 0,
        limit: 10,
      });
      expect(members.entities.map(({ id }) => id)).toEqual(["order-lanterns"]);
    } finally {
      await app.stop();
      await directory.cleanup();
    }
  },
  30000,
);
