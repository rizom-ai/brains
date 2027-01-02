import { createMockShell, recordStudioWorkspaces } from "@brains/plugins/test";
import type { DirectorySyncContext } from "../src/lib/sync-context";
import { syncContextOn } from "./sync-runtime";
import { describe, expect, it, mock } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  createServicePluginContext,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
  type ServicePluginContext,
} from "@brains/plugins";

import {
  directorySyncConfigSchema,
  type IDirectorySync,
  type IGitSync,
} from "../src/types";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import { DirectorySyncWorkspaceProvider } from "../src/lib/studio-workspace";
import {
  GIT_CONNECT_REFUSED_AT_SYNC,
  GIT_NOT_CONNECTED_YET,
} from "../src/lib/git-connect-refusal";
import { createMockDirectorySync, createMockGitSync } from "./fixtures";

const publicActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "visitor",
  actor: { kind: "user", userId: "visitor" },
  userPermissionLevel: "public",
  visibilityScope: "public",
  isAnchor: false,
};

const adminActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator-1",
  actor: { kind: "user", userId: "operator-1" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

async function createProviderContext(): Promise<{
  context: ServicePluginContext & Pick<DirectorySyncContext, "runtime">;
  getRegistration: () => StudioWorkspaceRegistration | undefined;
  enqueue: ReturnType<typeof mock>;
}> {
  const enqueue = mock(async () => "sync-job-1");
  const shell = createMockShell();
  const context = await syncContextOn(
    shell,
    createServicePluginContext(shell, "directory-sync"),
  );
  context.jobs.enqueue = enqueue;
  const { registered } = recordStudioWorkspaces(shell, {
    host: () => "/studio/workspaces/sync",
  });
  return { context, getRegistration: () => registered.at(-1), enqueue };
}

describe("directory-sync Studio workspace", () => {
  it("registers a safe provider snapshot and resolved management URL", async () => {
    const { context, getRegistration } = await createProviderContext();
    const operationStatus = new DirectorySyncOperationStatusService(
      context.runtimeState,
      context.jobs,
      context.logger,
      "/private/runtime/brain-data",
    );
    await operationStatus.initialize();
    await operationStatus.recordIssue({
      kind: "import",
      path: "note/broken.md",
      message: "Frontmatter is invalid",
    });
    await operationStatus.recordIssue({
      kind: "import",
      path: "note/another.md",
      message: "Required title is missing",
    });
    await operationStatus.recordIssue({
      kind: "placement",
      path: "note/book:intro",
      message: "Nested note cannot export",
    });
    const directorySync = createMockDirectorySync({
      getStatus: mock(async () => ({
        syncPath: "/private/runtime/brain-data",
        exists: true,
        watching: true,
        lastSync: new Date("2026-07-16T10:00:00.000Z"),
        files: [],
        stats: { totalFiles: 3, byEntityType: { note: 2, post: 1 } },
      })),
    });
    const gitSync = createMockGitSync({
      getStatus: mock(async () => ({
        isRepo: true,
        connected: true,
        hasChanges: true,
        ahead: 1,
        behind: 0,
        branch: "main",
        lastCommit: "abcdef123456",
        remote: "https://operator:secret@example.com/org/repo.git",
        files: [{ path: "note/one.md", status: " M" }],
      })),
    });
    const config = directorySyncConfigSchema.parse({
      autoSync: true,
      initialSync: false,
      git: {
        gitUrl: "https://operator:secret@example.com/org/repo.git",
      },
    });
    const provider = new DirectorySyncWorkspaceProvider({
      context,
      config,
      getDirectorySync: (): IDirectorySync => directorySync,
      getGitSync: (): IGitSync => gitSync,
      operationStatus,
    });

    expect(await provider.registerStudioWorkspace()).toBe(
      "/studio/workspaces/sync",
    );
    const registration = getRegistration();
    expect(registration).toMatchObject({
      id: "directory-sync:sync",
      label: "Sync",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 50,
    });
    if (!registration) throw new Error("Workspace was not registered");

    expect(await Promise.resolve(registration.accessHandler(publicActor))).toBe(
      false,
    );
    expect(await Promise.resolve(registration.accessHandler(adminActor))).toBe(
      true,
    );
    await expect(registration.dataProvider(publicActor)).rejects.toThrow(
      "admission policy",
    );
    const snapshot = await provider.getSnapshot();
    expect(snapshot).toMatchObject({
      health: "attention",
      directory: {
        displayPath: "brain-data",
        watching: true,
        totalFiles: 3,
      },
      git: {
        branch: "main",
        remoteLabel: "example.com/org/repo",
        changedFiles: [{ path: "note/one.md", status: "M" }],
      },
    });
    const rendered = await registration.dataProvider(adminActor);
    expect(rendered).toMatchObject({
      view: {
        title: "Sync",
        kicker: "Durability operations",
        primaryAction: { actionId: "sync", label: "Sync now", input: {} },
        // Settings repeats it, with the first notice's title as the reason.
        status: { label: "Needs attention", tone: "warn" },
      },
    });
    expect(JSON.stringify(rendered)).not.toContain('"id":"sync"');
    expect(JSON.stringify(rendered)).toContain('"type":"columns"');
    expect(JSON.stringify(rendered)).not.toContain('"type":"flow"');
    expect(JSON.stringify(rendered)).toContain('"label":"Connection"');
    expect(JSON.stringify(rendered)).toContain('"label":"Recent runs"');
    expect(JSON.stringify(rendered)).toContain('"presentation":"disclosure"');
    // Run history reads like Site's build history, and the page's other
    // list matches it: compact activity entries.
    expect(JSON.stringify(rendered)).toContain(
      '"id":"recent-runs","empty":"No directory sync runs have completed yet.","presentation":"activity"',
    );
    expect(JSON.stringify(rendered)).toContain(
      '"id":"changed-files","empty":"No changed files.","presentation":"activity"',
    );
    expect(JSON.stringify(rendered)).toContain('"details":[');
    expect(JSON.stringify(rendered)).toContain('"id":"sync-repository-facts"');
    expect(
      JSON.stringify(rendered).match(/"label":"Content files"/g),
    ).toHaveLength(1);
    expect(JSON.stringify(rendered).match(/"label":"Issues"/g)).toHaveLength(1);
    expect(JSON.stringify(rendered)).toContain(
      `"label":"Commit debounce","value":"${config.commitDebounce} ms"`,
    );
    expect(JSON.stringify(rendered)).toContain('"description":"Modified"');
    expect(JSON.stringify(rendered)).not.toContain("Git status");
    expect(JSON.stringify(rendered)).toContain(
      '"label":"State","value":"Needs attention"',
    );
    expect(JSON.stringify(rendered)).toContain('"label":"Types of entries"');
    expect(JSON.stringify(rendered)).toContain(
      '"label":"Branch","value":"main"',
    );
    expect(
      JSON.stringify(rendered).indexOf('"id":"sync-issues-import"'),
    ).toBeLessThan(JSON.stringify(rendered).indexOf('"id":"recent-runs"'));
    expect(JSON.stringify(rendered)).not.toContain('"type":"meters"');
    expect(JSON.stringify(rendered)).not.toContain('"type":"stats"');
    const issue = snapshot.issues[0];
    if (!issue) throw new Error("Expected a rendered sync issue");
    expect(JSON.stringify(rendered)).toContain(`Path: ${issue.path}`);
    expect(JSON.stringify(rendered)).toContain(`Occurred: ${issue.occurredAt}`);
    expect(
      JSON.stringify(rendered).match(/Content import needs attention/g),
    ).toHaveLength(1);
    expect(JSON.stringify(rendered)).toContain("2 recorded issues");
    expect(JSON.stringify(rendered)).toContain(
      "1 recorded issue · note/book:intro",
    );
    expect(JSON.stringify(rendered)).toContain("Content placement");
    expect(JSON.stringify(rendered)).toContain("Frontmatter is invalid");
    expect(JSON.stringify(rendered)).toContain("Required title is missing");
    expect(JSON.stringify(snapshot)).not.toContain("secret");
    expect(JSON.stringify(snapshot)).not.toContain("/private/runtime");

    const runId = await operationStatus.startRun("manual", "pulling");
    if (!runId) throw new Error("Run did not start");
    expect(await registration.dataProvider(adminActor)).toMatchObject({
      view: { primaryAction: { actionId: "sync", disabled: true } },
    });
    await operationStatus.clearRun(runId);
    expect(await registration.dataProvider(adminActor)).not.toHaveProperty(
      "view.primaryAction.disabled",
    );
  });

  for (const count of [0, 20, 21]) {
    it(`reports ${count} working-tree files without implying a partial list is complete`, async () => {
      const { context, getRegistration } = await createProviderContext();
      const operationStatus = new DirectorySyncOperationStatusService(
        context.runtimeState,
        context.jobs,
        context.logger,
        "/tmp/brain-data",
      );
      await operationStatus.initialize();
      const git = createMockGitSync({
        getStatus: async () => ({
          isRepo: true,
          connected: true,
          hasChanges: count > 0,
          branch: "main",
          ahead: 0,
          behind: 0,
          files: Array.from({ length: count }, (_, index) => ({
            path: `note/${index}.md`,
            status:
              index === 0
                ? "??"
                : index === 1
                  ? "unexpected-native-status"
                  : "AM",
          })),
        }),
      });
      const provider = new DirectorySyncWorkspaceProvider({
        context,
        config: directorySyncConfigSchema.parse({ initialSync: false }),
        operationStatus,
        getDirectorySync: (): IDirectorySync => createMockDirectorySync(),
        getGitSync: (): IGitSync => git,
      });
      await provider.registerStudioWorkspace();
      const registration = getRegistration();
      if (!registration) throw new Error("Missing sync workspace");
      const rendered = await registration.dataProvider(adminActor);
      const serialized = JSON.stringify(rendered);
      expect(rendered).toMatchObject({
        view: {
          blocks: [
            {
              type: "columns",
              primary: [
                { id: "recent-runs-section" },
                {
                  id: "changed-files-section",
                  metadata: [
                    `${Math.min(count, 20)} ${count > 20 ? "shown" : "changed"}`,
                  ],
                  blocks: [
                    {
                      id: "changed-files",
                      empty: "No changed files.",
                      items: Array.from(
                        { length: Math.min(count, 20) },
                        (_, index) => ({
                          title: `note/${index}.md`,
                          description:
                            index === 0
                              ? "New file"
                              : index === 1
                                ? "Changed (unexpected-native-status)"
                                : "Added",
                          metadata: [],
                        }),
                      ),
                    },
                    ...(count > 20
                      ? [
                          {
                            id: "changed-files-remainder",
                            text: "Showing the first 20 changed files. The rest are not shown.",
                          },
                        ]
                      : []),
                  ],
                },
              ],
            },
          ],
        },
      });
      expect(serialized).toContain(
        '"label":"Remote","value":"Local history only"',
      );
      expect(serialized.includes('"id":"changed-files-remainder"')).toBe(
        count > 20,
      );
      expect(serialized).not.toContain('"title":"note/20.md"');
    });
  }

  // The first connection could not reach the repository; every sync tries
  // again. Studio says so as the state, not only through a failed sync.
  it("shows a repository not reached yet as not connected yet", async () => {
    const { context, getRegistration } = await createProviderContext();
    const operationStatus = new DirectorySyncOperationStatusService(
      context.runtimeState,
      context.jobs,
      context.logger,
      "/tmp/brain-data",
    );
    await operationStatus.initialize();
    const failed = await operationStatus.startRun("periodic", "pulling");
    if (!failed) throw new Error("Expected a tracked run");
    await operationStatus.failRun(
      failed,
      `${GIT_NOT_CONNECTED_YET} fatal: repository not found`,
    );
    const git = createMockGitSync({
      getStatus: async () => ({
        isRepo: true,
        connected: false,
        hasChanges: false,
        branch: "main",
        ahead: 0,
        behind: 0,
        files: [],
      }),
    });
    const provider = new DirectorySyncWorkspaceProvider({
      context,
      config: directorySyncConfigSchema.parse({ initialSync: false }),
      operationStatus,
      getDirectorySync: (): IDirectorySync => createMockDirectorySync(),
      getGitSync: (): IGitSync => git,
    });
    await provider.registerStudioWorkspace();
    const registration = getRegistration();
    if (!registration) throw new Error("Missing sync workspace");

    const snapshot = await provider.getSnapshot();
    expect(snapshot).toMatchObject({
      health: "not-connected",
      git: { connected: false },
    });
    // A clean checkout that never reached its repository is not in order:
    // the sync that failed to reach it keeps its reason.
    expect(snapshot.issues.map(({ kind }) => kind)).toEqual(["git"]);
    const rendered = JSON.stringify(
      await registration.dataProvider(adminActor),
    );
    expect(rendered).toContain('"label":"State","value":"Not connected yet"');
    expect(rendered).toContain('"id":"sync-not-connected"');
    expect(rendered).toContain(GIT_NOT_CONNECTED_YET);

    // Reached and refused, the notice says so in the refusal's own words,
    // once: the standing issue is that notice.
    await operationStatus.recordIssue({
      kind: "connection",
      message: GIT_CONNECT_REFUSED_AT_SYNC,
    });
    const refusedView = z
      .object({
        view: z.object({
          blocks: z.array(z.looseObject({ id: z.string() })),
          status: z.unknown(),
        }),
      })
      .parse(await registration.dataProvider(adminActor));
    const refused = JSON.stringify(refusedView);
    expect(refused).toContain('"label":"State","value":"Not connected yet"');
    expect(
      JSON.stringify(refusedView.view.blocks).split(
        GIT_CONNECT_REFUSED_AT_SYNC,
      ),
    ).toHaveLength(2);
    expect(refusedView.view.status).toEqual({
      label: "Not connected yet",
      tone: "warn",
    });
    expect(
      refusedView.view.blocks.find(({ id }) => id === "sync-not-connected"),
    ).toMatchObject({
      title: "Repository connection refused",
      text: GIT_CONNECT_REFUSED_AT_SYNC,
    });
    expect(
      refusedView.view.blocks.some(({ id }) => id === "sync-issues-connection"),
    ).toBe(false);
  });

  it("names the files an ignore rule keeps out, and the settings sync does not use", async () => {
    const { context, getRegistration } = await createProviderContext();
    const operationStatus = new DirectorySyncOperationStatusService(
      context.runtimeState,
      context.jobs,
      context.logger,
      "/tmp/brain-data",
    );
    await operationStatus.initialize();
    const files = createMockDirectorySync();
    const directorySync = createMockDirectorySync({
      fileOps: {
        ...files.fileOps,
        getAllSyncFiles: async () => [
          "drafts/one.md",
          "image/map.png",
          "private-plan.md",
          "seen.md",
        ],
      },
    });
    const git = createMockGitSync({
      getStatus: async () => ({
        isRepo: true,
        connected: true,
        hasChanges: false,
        ahead: 0,
        behind: 0,
        branch: "main",
        remote: "https://github.com/org/repo.git",
        files: [],
        // A file of no entry, such as a system's own, is nobody's loss.
        ignored: [".DS_Store", "drafts/", "image/map.png", "private-plan.md"],
        settingsNotUsed: ["http.proxy", "http.sslcainfo"],
      }),
    });
    const provider = new DirectorySyncWorkspaceProvider({
      context,
      config: directorySyncConfigSchema.parse({ git: { repo: "org/repo" } }),
      operationStatus,
      getDirectorySync: (): IDirectorySync => directorySync,
      getGitSync: (): IGitSync => git,
    });
    await provider.registerStudioWorkspace();
    const registration = getRegistration();
    if (!registration) throw new Error("Missing sync workspace");

    const { view } = z
      .object({
        view: z.object({
          blocks: z.array(z.looseObject({ id: z.string() })),
          status: z.unknown(),
        }),
      })
      .parse(await registration.dataProvider(adminActor));

    expect(view.blocks.find(({ id }) => id === "sync-left-out")).toMatchObject({
      type: "notice",
      tone: "warn",
      title: "3 files are left out of the repository",
      text: "A rule in .gitignore matches what is listed here, so only this server has it. To include it, change the rule.",
      details: ["drafts/one.md", "image/map.png", "private-plan.md"],
    });
    expect(
      view.blocks.find(({ id }) => id === "sync-settings-not-used"),
    ).toMatchObject({
      type: "notice",
      tone: "warn",
      title: "Sync does not use 2 Git settings of this computer",
      text: "If this repository can't be reached, or its files are incomplete, set what it needs for the content folder alone: git config --file test/.git/config <name> <value>. Then sync again.",
      details: ["http.proxy", "http.sslcainfo"],
    });
    // The rule is somebody's choice: syncing works as it is set up.
    expect(view.status).toEqual({ label: "In order", tone: "good" });
  });

  it("routes Sync now through the shared queued request and enforces admin permission", async () => {
    const { context, getRegistration, enqueue } = await createProviderContext();
    const operationStatus = new DirectorySyncOperationStatusService(
      context.runtimeState,
      context.jobs,
      context.logger,
      "/tmp/brain-data",
    );
    await operationStatus.initialize();
    const provider = new DirectorySyncWorkspaceProvider({
      context,
      config: directorySyncConfigSchema.parse({
        autoSync: false,
        initialSync: false,
        git: { repo: "org/repo" },
      }),
      getDirectorySync: (): IDirectorySync => createMockDirectorySync(),
      getGitSync: (): IGitSync => createMockGitSync(),
      operationStatus,
    });
    await provider.registerStudioWorkspace();
    const registration = getRegistration();
    if (!registration?.actionHandler) {
      throw new Error("Workspace action handler was not registered");
    }

    await expect(
      registration.actionHandler({ actionId: "sync", input: {} }, publicActor),
    ).rejects.toThrow("admission policy");

    const result = await registration.actionHandler(
      { actionId: "sync", input: {} },
      adminActor,
    );
    expect(result).toMatchObject({
      accepted: true,
      status: "queued",
      jobId: "sync-job-1",
    });
    expect(enqueue).toHaveBeenCalledWith({
      type: "sync-request",
      data: {
        source: "studio:operator-1",
        runId: expect.any(String),
        interfaceType: "studio",
        channelId: undefined,
      },
      toolContext: {
        interfaceType: "studio",
        actor: { kind: "user", userId: "operator-1" },
        userPermissionLevel: "admin",
      },
    });
  });
});
