import { expect, it } from "bun:test";
import { createTestDirectory } from "@brains/test-utils";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";

it.each(["projects", "initiatives"])(
  "Chat boots with %s without seeding admin content",
  async (key) => {
    const directory = await createTestDirectory();
    const yaml =
      key === "projects"
        ? fullPresetYaml
        : fullPresetYaml +
          `  action-board:\n    projectGrouping: ${key}\nadd: [action-board]\n`;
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
