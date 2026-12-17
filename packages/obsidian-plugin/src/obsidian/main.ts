import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  requestUrl,
  type App,
  type ObsidianProtocolData,
  type TAbstractFile,
} from "obsidian";
import {
  ChangeFollower,
  type Watching,
  ChangeWatcher,
  fullSyncDue,
  DriveAuthError,
  DriveClient,
  DriveMissingError,
  DriveOfflineError,
  DriveUnavailableError,
  MIN_BRAIN_VERSION,
  SyncEngine,
  mergePartial,
  type AskAnswer,
  type BrainsAnswer,
  type FileNote,
  type RelatedAnswer,
  type SearchAnswer,
  type HttpFetch,
  type SyncReport,
  type SyncState,
} from "@brains/vault-sync";
import { acceptConnect, originOf, type PendingConnect } from "./connect";
import { getErrorMessage } from "@brains/utils/error";
import { ASK_VIEW, AskView } from "./ask-view";
import { capturedNote, linkOf } from "./capture";
import { explorerMarks } from "./explorer-marks";
import { FileListMarks } from "./file-list-marks";
import { OtherBrainsAsking } from "./related-model";
import { RELATED_VIEW, RelatedView } from "./related-view";
import { EntryLinkSuggest, suggestFirst } from "./entry-link-suggest";
import {
  otherBrainAddress,
  otherBrainFile,
  readingState,
  resolveNotice,
} from "./entry-link-model";
import {
  CaptureModal,
  ConfirmModal,
  ConflictModal,
  DeletesModal,
  FilesModal,
  FirstSyncModal,
  SharedEntryModal,
} from "./modals";
import { BUSY_MS, ObsidianVault } from "./obsidian-vault";
import { PersonDeletes } from "./person-deletes";
import { Soon } from "./soon";
import { obsidianFiles } from "../vault-files/vault-files";
import {
  addressKey,
  keepPassword,
  loadPluginData,
  parsePluginData,
  storedPluginData,
  storesPassword,
  stateFor,
  withState,
  type RizomBrainSettings,
  type PluginData,
} from "./settings";

/** The `obsidian://` action the brain hands a new app password back to. */
const PROTOCOL_ACTION = "rizom-brain";

/** How long after a delete or a rename the brain is told: a run of them makes one sync. */
const SYNC_SOON_MS = 1_000;

/** Requests through Obsidian, on desktop and mobile, without CORS. */
const obsidianFetch: HttpFetch = async (request) => {
  const body =
    request.body === undefined
      ? undefined
      : new Uint8Array(request.body).buffer;
  const response = await requestUrl({
    url: request.url,
    method: request.method,
    headers: request.headers,
    ...(body !== undefined && { body }),
    throw: false,
  });
  return {
    status: response.status,
    headers: Object.fromEntries(
      Object.entries(response.headers).map(([name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    ),
    body: new Uint8Array(response.arrayBuffer),
  };
};

const STATUS_TEXT: Record<SyncReport["status"], string> = {
  synced: "Brain: synced",
  "first-sync": "Brain: waiting to start",
  offline: "Brain: offline",
  unavailable: "Brain: not answering, trying again",
  "signed-out": "Brain: sign in again",
  "no-drive": "Brain: no drive at this address",
  "old-brain": "Brain: needs a newer brain",
};

/** What a person is told when their brain is from before the sync endpoints. */
const TOO_OLD = `Your brain is older than this plugin needs. It needs version ${MIN_BRAIN_VERSION} or later; ask whoever runs your brain to update it. Nothing was changed.`;

/** The Drive section of the brain's Account page, where Connect is confirmed. */
function connectUrl(origin: string, state: string): string {
  const account = encodeURIComponent("studio:account");
  return `${origin}/studio/workspaces/${account}?section=drive&connect=obsidian&state=${encodeURIComponent(state)}`;
}

function randomState(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default class RizomBrainPlugin extends Plugin {
  data: PluginData = parsePluginData({});
  private vault: ObsidianVault | undefined;
  private engine: SyncEngine | undefined;
  private statusEl: HTMLElement | undefined;
  private issues: FileNote[] = [];
  private localOnly: FileNote[] = [];
  private fileListMarks: FileListMarks | undefined;
  private marksTimer: number | undefined;
  /** How many conflicts wait for the person to choose a version. */
  private conflicts = 0;
  private status: SyncReport["status"] | "not-connected" = "not-connected";
  private saveTimers = new Map<string, number>();
  /** The deletes Obsidian was asked to make: the person's own. */
  private readonly personDeletes = new PersonDeletes();
  /** A sync a moment after a delete or a rename, so the brain follows now. */
  private readonly syncSoon = new Soon(
    () => void this.syncNow(),
    SYNC_SOON_MS,
    {
      set: (run, ms): number => window.setTimeout(run, ms),
      clear: (id): void => window.clearTimeout(id),
    },
  );
  private interval: number | undefined;
  /** Waits on the brain for changes, so they arrive as they happen. */
  private readonly follower = new ChangeFollower({
    watch: (_key, onChange, onReset): Watching => {
      const watcher = new ChangeWatcher({
        drive: this.drive(),
        onChange,
        onReset,
      });
      watcher.start();
      return watcher;
    },
    syncTypes: async (types): Promise<void> => {
      const engine = this.getEngine();
      if (engine) await this.run(() => engine.syncTypes(types));
    },
    fullSync: (): void => void this.syncNow(),
  });
  /**
   * Related across brains: asked only with the option on, after 2 s on a
   * note, and kept until it is saved.
   */
  private readonly otherBrains = new OtherBrainsAsking({
    enabled: (): boolean => this.config.relatedOtherBrains,
    ask: async (path): Promise<RelatedAnswer | undefined> =>
      this.getEngine()?.related(path, undefined, { brains: "all" }),
    wait: (ms): Promise<void> =>
      new Promise((resolve) => {
        window.setTimeout(resolve, ms);
      }),
  });
  private lastFullSync = 0;
  private settingTab: RizomBrainSettingTab | undefined;
  /** Writes of the plugin's data file, one after another. */
  private saving: Promise<void> = Promise.resolve();
  /** The "brain is too old" notice is shown once, not at every sync. */
  private toldTooOld = false;
  /** The Connect request this vault opened, until the brain answers it. */
  private pendingConnect: PendingConnect | undefined;
  /** Every engine call runs after the one before, across engines too. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Which brain and app password the engine was made for. */
  private engineFor = "";
  /** One dialog of each kind at a time. */
  private asking = { firstSync: false, deletes: false, conflicts: false };

  override async onload(): Promise<void> {
    const stored: unknown = await this.loadData();
    this.data = loadPluginData(stored, this.app.secretStorage);
    // A password an older version left in the data file is taken out of it.
    if (storesPassword(stored))
      await this.saveData(storedPluginData(this.data));
    this.vault = new ObsidianVault(this.app);
    this.settingTab = new RizomBrainSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);

    this.statusEl = this.addStatusBarItem();
    this.statusEl.addClass("rizom-brain-status");
    this.statusEl.onClickEvent(() =>
      this.conflicts > 0 ? void this.showConflicts() : this.showFiles(),
    );
    this.renderStatus();

    this.addCommand({
      id: "sync-now",
      name: "Sync with your brain now",
      callback: () => void this.syncNow(),
    });
    this.addCommand({
      id: "show-unsynced-files",
      name: "Show files that are not synced",
      callback: () => this.showFiles(),
    });
    this.registerView(
      RELATED_VIEW,
      (leaf) =>
        new RelatedView(
          leaf,
          async (path) => this.getEngine()?.related(path),
          this.otherBrains,
        ),
    );
    this.registerView(
      ASK_VIEW,
      (leaf) =>
        new AskView(leaf, {
          ask: async (input): Promise<AskAnswer | undefined> =>
            this.getEngine()?.ask(input),
          answer: async (input): Promise<AskAnswer | undefined> =>
            this.getEngine()?.answerAsk(input),
        }),
    );
    this.addCommand({
      id: "ask",
      name: "Ask your brain",
      callback: () => void this.showAsk(),
    });
    this.addRibbonIcon(
      "message-circle-question",
      "Ask your brain",
      () => void this.showAsk(),
    );
    this.addCommand({
      id: "show-related",
      name: "Show what your brain relates to this note",
      callback: () => void this.showRelated(),
    });
    // The panel follows the note that is open.
    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        if (file) this.showAsItReads(file.path);
        for (const leaf of this.app.workspace.getLeavesOfType(RELATED_VIEW)) {
          if (leaf.view instanceof RelatedView) void leaf.view.show(file);
        }
      }),
    );
    // Links to other brains' entries: offered after [[@, and opened as
    // their pages.
    const entryLinks = new EntryLinkSuggest(this.app, {
      brains: async (): Promise<BrainsAnswer | undefined> =>
        this.getEngine()?.brains(),
      search: async (query, brain): Promise<SearchAnswer | undefined> =>
        this.getEngine()?.search(query, 20, { brains: brain }),
    });
    this.registerEditorSuggest(entryLinks);
    suggestFirst(this.app, entryLinks);
    this.followOtherBrainLinks();
    this.addCommand({
      id: "capture",
      name: "Send a thought to your brain",
      callback: () => this.capture(""),
    });
    this.addCommand({
      id: "capture-selection",
      name: "Send the selection to your brain",
      editorCheckCallback: (checking, editor) => {
        const selection = editor.getSelection();
        if (selection.trim() === "") return false;
        if (!checking) this.capture(selection);
        return true;
      },
    });
    this.addRibbonIcon("send", "Send a thought to your brain", () =>
      this.capture(""),
    );
    this.addCommand({
      id: "publish",
      name: "Publish this entry",
      // For an entry in a type's folder: a post, a deck, a project.
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (file?.extension !== "md" || !file.path.includes("/")) return false;
        if (!checking) this.askToPublish(file);
        return true;
      },
    });
    this.addCommand({
      id: "settle-conflicts",
      name: "Compare and settle conflicts",
      callback: () => void this.showConflicts(),
    });
    this.addCommand({
      id: "connect",
      name: "Connect to your brain",
      callback: () => this.startConnect(),
    });

    this.registerObsidianProtocolHandler(
      PROTOCOL_ACTION,
      (params) => void this.finishConnect(params),
    );

    this.app.workspace.onLayoutReady(() => {
      this.fileListMarks = new FileListMarks(this.app);
      // A file list opened later gets its marks too.
      this.registerEvent(
        this.app.workspace.on("layout-change", () => this.markFilesSoon()),
      );
      this.registerVaultEvents();
      this.restartInterval();
      void this.syncNow();
    });
  }

  override onunload(): void {
    for (const timer of this.saveTimers.values()) window.clearTimeout(timer);
    if (this.marksTimer !== undefined) window.clearTimeout(this.marksTimer);
    this.syncSoon.stop();
    this.fileListMarks?.clear();
    this.follower.stop();
  }

  /** The brain and app password the settings name; "" when not connected. */
  private watchKey(): string {
    const { address, username, password } = this.config;
    const brain = addressKey(address);
    return this.connected() && brain !== ""
      ? `${brain} ${username} ${password}`
      : "";
  }

  get config(): RizomBrainSettings {
    return this.data.settings;
  }

  /**
   * Change settings. Each brain keeps its own sync state, so editing the
   * address, even one letter and back, loses nothing.
   */
  async updateSettings(change: Partial<RizomBrainSettings>): Promise<void> {
    this.data.settings = { ...this.data.settings, ...change };
    keepPassword(this.app.secretStorage, this.data.settings.password);
    await this.saveData(storedPluginData(this.data));
    // Nothing is asked while the settings are typed: a watcher on a brain
    // they no longer name stops, and the next sync starts the right one.
    this.follower.settingsChanged(this.watchKey());
  }

  /** The marks were turned on or off in the settings. */
  settingsMarksChanged(): void {
    this.markFilesSoon();
  }

  /** The settings were closed: sync with what they now say. */
  settingsClosed(): void {
    if (this.connected() && this.follower.state() === "idle") {
      void this.syncNow();
    }
  }

  /** Run an engine call after the one before, whichever engine made it. */
  private serially<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private connected(): boolean {
    const { address, username, password } = this.config;
    return address.trim() !== "" && username !== "" && password !== "";
  }

  private drive(): DriveClient {
    const { address, username, password } = this.config;
    return new DriveClient({ address, username, password }, obsidianFetch);
  }

  private getEngine(): SyncEngine | undefined {
    if (!this.connected() || !this.vault) return undefined;
    const { address, username, password } = this.config;
    const key = addressKey(address);
    if (key === "") return undefined;
    const made = `${key} ${username} ${password}`;
    if (!this.engine || this.engineFor !== made) {
      this.engineFor = made;
      this.engine = new SyncEngine({
        vault: this.vault,
        drive: this.drive(),
        generated: obsidianFiles(this.vault),
        // The state of the brain this engine syncs with, and no other.
        store: {
          load: async (): Promise<SyncState> => stateFor(this.data, key),
          // One write of the data file at a time: files fetched together
          // each record themselves, and the last write holds them all.
          save: (state): Promise<void> => {
            this.data = withState(this.data, key, state);
            const saved = this.saving.then(() =>
              this.saveData(storedPluginData(this.data)),
            );
            this.saving = saved.catch(() => undefined);
            return saved;
          },
        },
      });
    }
    return this.engine;
  }

  /** Mark the file list again, a moment after the last of a run of changes. */
  private markFilesSoon(): void {
    if (this.marksTimer !== undefined) window.clearTimeout(this.marksTimer);
    this.marksTimer = window.setTimeout(() => {
      this.marksTimer = undefined;
      void this.markFiles();
    }, 400);
  }

  /** Show beside each file's name what it is to the brain. */
  private async markFiles(): Promise<void> {
    const engine = this.getEngine();
    if (!engine || !this.config.showMarks) {
      this.fileListMarks?.clear();
      return;
    }
    const marks = await this.serially(() => engine.fileMarks());
    this.fileListMarks?.show(
      explorerMarks(
        marks,
        this.issues.map((issue) => issue.path),
      ),
    );
  }

  /**
   * Note each delete Obsidian is asked to make. Its delete event tells of a
   * file that left the vault, not of who removed it; every delete made in
   * Obsidian goes through one of these two calls, and a file removed from
   * outside (a git branch switch, another sync tool) through neither.
   */
  private watchPersonDeletes(): void {
    const vault = this.app.vault;
    const noting =
      <Rest extends unknown[]>(
        make: (file: TAbstractFile, ...rest: Rest) => Promise<void>,
      ) =>
      async (file: TAbstractFile, ...rest: Rest): Promise<void> => {
        const done = this.personDeletes.asked(file.path);
        try {
          await make(file, ...rest);
        } finally {
          done();
        }
      };
    const trash = vault.trash.bind(vault);
    const remove = vault.delete.bind(vault);
    const notingTrash = noting(trash);
    const notingRemove = noting(remove);
    vault.trash = notingTrash;
    vault.delete = notingRemove;
    this.register(() => {
      // Wrapped again by another plugin since: theirs stays, around ours.
      if (vault.trash === notingTrash) vault.trash = trash;
      if (vault.delete === notingRemove) vault.delete = remove;
    });
  }

  private registerVaultEvents(): void {
    const vault = this.vault;
    if (!vault) return;
    this.watchPersonDeletes();
    // Whatever changed, by whom: the marks follow.
    const changed = (): void => this.markFilesSoon();
    this.registerEvent(this.app.vault.on("create", changed));
    this.registerEvent(this.app.vault.on("modify", changed));
    this.registerEvent(this.app.vault.on("delete", changed));
    this.registerEvent(this.app.vault.on("rename", changed));
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (!(file instanceof TFile) || vault.isOwnEvent(file.path)) return;
        vault.noteEdit(file.path);
        if (this.config.syncOnSave) this.scheduleUpload(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (!(file instanceof TFile) || vault.isOwnEvent(file.path)) return;
        vault.noteEdit(file.path);
        if (this.config.syncOnSave) this.scheduleUpload(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (!(file instanceof TFile) || vault.isOwnEvent(file.path)) return;
        // A file that went missing some other way is not deleted in the
        // brain on its own: the next sync asks about it.
        if (!this.personDeletes.covers(file.path)) return;
        const engine = this.getEngine();
        if (!engine) return;
        void this.serially(() => engine.noteDeleted(file.path));
        this.syncSoon.ask();
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (!(file instanceof TFile)) return;
        if (vault.isOwnEvent(file.path) || vault.isOwnEvent(oldPath)) return;
        const engine = this.getEngine();
        if (engine) {
          void this.serially(() => engine.noteRenamed(oldPath, file.path));
          this.syncSoon.ask();
        }
      }),
    );
  }

  /** Upload a saved file once the person has stopped typing in it. */
  private scheduleUpload(path: string): void {
    const previous = this.saveTimers.get(path);
    if (previous !== undefined) window.clearTimeout(previous);
    this.saveTimers.set(
      path,
      window.setTimeout(() => {
        this.saveTimers.delete(path);
        const engine = this.getEngine();
        if (engine) {
          void this.run(() => engine.syncFile(path));
        }
      }, BUSY_MS + 500),
    );
  }

  /** Every minute: compare everything again when it is due. */
  private restartInterval(): void {
    if (this.interval !== undefined) window.clearInterval(this.interval);
    this.interval = window.setInterval(() => {
      if (
        fullSyncDue(
          Date.now(),
          this.lastFullSync,
          this.config.intervalMinutes,
          this.follower.state(),
        )
      ) {
        void this.syncNow();
      }
    }, 60_000);
    this.registerInterval(this.interval);
  }

  async syncNow(): Promise<void> {
    const engine = this.getEngine();
    if (!engine) {
      this.follower.follow("");
      this.status = "not-connected";
      this.renderStatus();
      return;
    }
    this.renderStatus("Brain: syncing…");
    this.lastFullSync = Date.now();
    // Watching starts before the compare, so a change made while it runs is
    // told afterwards instead of missed.
    this.follower.follow(this.watchKey());
    await this.run(() => engine.sync());
  }

  /**
   * Run a sync step and show what it did. One that fails says so in the
   * status bar and a notice; the next sync tries again.
   */
  private async run(work: () => Promise<SyncReport>): Promise<void> {
    try {
      this.show(await this.serially(work));
    } catch (error) {
      this.renderStatus("Brain: sync failed");
      new Notice(
        `Rizom Brain could not sync: ${getErrorMessage(error)} It tries again at the next sync.`,
        10_000,
      );
    }
  }

  /** Show what a sync did, and ask what it could not decide alone. */
  private show(report: SyncReport): void {
    this.status = report.status;
    // A file that went up or came down needs no attention any more.
    const inStep = [...report.uploaded, ...report.downloaded];
    if (report.status === "synced" || report.localOnly.length > 0) {
      this.localOnly = mergePartial(
        this.localOnly,
        report.localOnly,
        report.scope,
        inStep,
      );
    }
    if (report.status === "synced") {
      this.issues = mergePartial(
        this.issues,
        report.issues,
        report.scope,
        inStep,
      );
    }
    this.renderStatus();

    if (report.status === "old-brain" && !this.toldTooOld) {
      this.toldTooOld = true;
      new Notice(TOO_OLD, 0);
    }
    if (report.status === "signed-out") {
      new Notice(
        "Your brain did not accept the app password. It may have expired or been revoked: connect again in the Rizom Brain settings. Nothing was changed.",
        0,
      );
    }
    for (const notice of report.notices) {
      if (notice.kind === "conflict") {
        // Stays until it is clicked, and then shows both versions.
        new Notice(
          `${notice.path} was also changed in your brain. Your brain's version is here now; yours is kept in ${notice.copy}${notice.inInbox ? " and in your brain's Inbox" : ""}. Click to compare and choose.`,
          0,
        ).messageEl.addEventListener("click", () => void this.showConflicts());
      } else if (notice.kind === "conflict-changed") {
        new Notice(
          `${notice.path} changed after its two versions were shown, so nothing was replaced. Click to compare them again.`,
          0,
        ).messageEl.addEventListener("click", () => void this.showConflicts());
      } else {
        new Notice(
          `${notice.from} could not be renamed to ${notice.to}: ${notice.reason} It was renamed back.`,
          10_000,
        );
      }
    }
    void this.countConflicts();
    this.markFilesSoon();
    const engine = this.getEngine();
    if (report.firstSync && engine && !this.asking.firstSync) {
      this.asking.firstSync = true;
      new FirstSyncModal(
        this.app,
        report.firstSync,
        () => {
          void this.run(() => engine.applyFirstSync());
        },
        () => {
          this.asking.firstSync = false;
        },
      ).open();
    }
    if (report.decision && engine && !this.asking.deletes) {
      this.asking.deletes = true;
      new DeletesModal(
        this.app,
        report.decision,
        (answer) => {
          void this.run(() => engine.resolveDeletes(answer));
        },
        () => {
          this.asking.deletes = false;
        },
      ).open();
    }
  }

  private renderStatus(override?: string): void {
    if (!this.statusEl) return;
    const attention = this.issues.length;
    const conflicts = this.conflicts;
    const text =
      override ??
      (this.status === "not-connected"
        ? "Brain: not connected"
        : this.status === "synced" && conflicts > 0
          ? `Brain: ${conflicts} conflict${conflicts === 1 ? "" : "s"} to settle`
          : this.status === "synced" && attention > 0
            ? `Brain: ${attention} file${attention === 1 ? "" : "s"} need attention`
            : STATUS_TEXT[this.status]);
    this.statusEl.setText(text);
    this.statusEl.setAttr(
      "aria-label",
      conflicts > 0
        ? "Compare and settle conflicts"
        : "Show files that are not synced with your brain",
    );
  }

  /**
   * Quick capture: ask for a text and a title, and make the note at the top
   * of the vault. It goes to the brain as any new note does.
   */
  capture(text: string): void {
    new CaptureModal(this.app, text, (captured, title) => {
      // A web address alone is a link: the brain fetches and describes it,
      // and asks before it saves it.
      const link = linkOf(captured);
      if (link !== undefined) {
        void this.showAsk()
          .then((view) => view?.put(`Save this link: ${link}`))
          .then((sent) => {
            // Nothing is dropped without a word.
            if (sent !== true) {
              new Notice(
                `The link was not sent: your brain is still answering, or the Ask panel could not open. Try again in a moment. ${link}`,
                0,
              );
            }
          });
        return;
      }
      const note = capturedNote(
        captured,
        title,
        (path) => this.app.vault.getAbstractFileByPath(path) !== null,
      );
      if (!note) {
        new Notice("Nothing was sent: it needs some text and a title.");
        return;
      }
      void this.app.vault.create(note.path, note.content).then(
        () =>
          new Notice(
            this.connected()
              ? `Sent to your brain as ${note.path}.`
              : `Saved as ${note.path}. It goes to your brain once you connect.`,
          ),
        (error: unknown) =>
          new Notice(`The note could not be made: ${getErrorMessage(error)}`),
      );
    }).open();
  }

  /** Publishing is public: ask once before the brain is asked. */
  private askToPublish(file: TFile): void {
    new ConfirmModal(
      this.app,
      {
        question: `Publish ${file.basename}?`,
        detail:
          "Your brain publishes it now, where entries of its kind are published. What you changed here is sent first.",
        yes: "Publish",
      },
      () => void this.publish(file),
    ).open();
  }

  /** Ask the brain to publish the entry a file is, and say how it went. */
  private async publish(file: TFile): Promise<void> {
    const engine = this.getEngine();
    if (!engine) {
      new Notice("Connect to your brain in the Rizom Brain settings first.");
      return;
    }
    const working = new Notice(`Publishing ${file.basename}…`, 0);
    try {
      const answer = await this.serially(() => engine.publish(file.path));
      const said: Record<
        Exclude<typeof answer.status, "published" | "refused" | "unsent">,
        string
      > = {
        "not-in-brain":
          "This file is not in your brain, so it cannot be published.",
        conflict: `${file.basename} was also changed in your brain, so nothing was published. Settle the conflict first, then publish.`,
        "old-brain":
          "Your brain is from before it could publish from here. Update it to use this.",
        offline: "Your brain cannot be reached. Nothing was published.",
        unavailable:
          "Your brain cannot publish right now. Nothing was published.",
        "signed-out":
          "Your brain did not accept the app password. Connect again in the Rizom Brain settings.",
      };
      if (answer.status === "published") {
        new Notice(
          `Published ${file.basename}.${answer.url === undefined ? "" : ` It is at ${answer.url}.`}`,
          10_000,
        );
        // The brain marked it published: bring that into the file.
        void this.syncNow();
      } else if (answer.status === "refused") {
        new Notice(
          `Your brain did not publish ${file.basename}: ${answer.reason}`,
          0,
        );
      } else if (answer.status === "unsent") {
        new Notice(
          `Nothing was published: what you changed in ${file.basename} could not be sent first. ${answer.reason}`,
          0,
        );
      } else {
        new Notice(said[answer.status], 10_000);
      }
      // Whatever came of it, a save may have gone up or lost on the way.
      void this.countConflicts();
      this.markFilesSoon();
    } catch (error) {
      new Notice(`Publishing failed: ${getErrorMessage(error)}`, 10_000);
    } finally {
      working.hide();
    }
  }

  /** Open the Ask panel in the right sidebar, and hand it back. */
  async showAsk(): Promise<AskView | undefined> {
    const { workspace } = this.app;
    const open = workspace.getLeavesOfType(ASK_VIEW)[0];
    const leaf = open ?? workspace.getRightLeaf(false);
    if (!leaf) return undefined;
    if (!open) await leaf.setViewState({ type: ASK_VIEW, active: true });
    await workspace.revealLeaf(leaf);
    return leaf.view instanceof AskView ? leaf.view : undefined;
  }

  /** Open the panel of related entries in the right sidebar. */
  async showRelated(): Promise<void> {
    const { workspace } = this.app;
    const open = workspace.getLeavesOfType(RELATED_VIEW)[0];
    const leaf = open ?? workspace.getRightLeaf(false);
    if (!leaf) return;
    if (!open) await leaf.setViewState({ type: RELATED_VIEW, active: true });
    await workspace.revealLeaf(leaf);
  }

  /**
   * A click on a link to another brain's entry opens its copy in the vault
   * when this brain took one, else its page in the browser, else the text
   * its brain shares with this one, to read. Every link Obsidian opens, in
   * reading view and as you edit, goes through `openLinkText`, which would
   * make a file of an address it cannot place; such a link is taken before
   * it gets there, and every other link goes on as ever.
   */
  private followOtherBrainLinks(): void {
    const { workspace } = this.app;
    const original = workspace.openLinkText;
    const following: typeof original = async (linktext, ...rest) => {
      const address = otherBrainAddress(linktext);
      // A copy taken into this brain is a file in the vault: it opens here.
      if (
        address === undefined ||
        this.app.vault.getAbstractFileByPath(otherBrainFile(address)) instanceof
          TFile
      ) {
        return original.call(workspace, linktext, ...rest);
      }
      await this.openOtherEntry(address);
    };
    workspace.openLinkText = following;
    // Put back as it was, unless something else took it over since.
    this.register(() => {
      if (workspace.openLinkText === following) {
        workspace.openLinkText = original;
      }
    });
  }

  /**
   * Another brain's entry opens as it reads: the vault holds it as its
   * owner wrote it, and an edit would be undone at the next sync.
   */
  private showAsItReads(path: string): void {
    const leaf = this.app.workspace.getMostRecentLeaf();
    const reading = leaf ? readingState(path, leaf.getViewState()) : undefined;
    if (leaf && reading) void leaf.setViewState(reading);
  }

  /**
   * Open another brain's entry: the copy the brain holds, in the vault;
   * its page in the browser; or the text that brain shares with this one,
   * to read. Else say why not.
   */
  private async openOtherEntry(address: string): Promise<void> {
    const answer = await this.getEngine()?.resolve(address, { readable: true });
    if (answer?.status === "copy") {
      const copy = this.app.vault.getAbstractFileByPath(answer.path);
      if (copy instanceof TFile) {
        await this.app.workspace.getLeaf().openFile(copy);
        return;
      }
    }
    if (answer?.status === "shared") {
      new SharedEntryModal(this.app, { address, ...answer }).open();
      return;
    }
    const notice = resolveNotice(address, answer);
    if (notice !== undefined) new Notice(notice);
    if (answer?.status === "found") window.open(answer.url);
  }

  /** Count the conflicts that wait, for the status bar. */
  private async countConflicts(): Promise<void> {
    const engine = this.getEngine();
    if (!engine) return;
    const open = await this.serially(() => engine.openConflicts());
    this.conflicts = open.length;
    this.renderStatus();
  }

  /** Show the conflicts that wait, for the person to choose a version of each. */
  async showConflicts(): Promise<void> {
    const engine = this.getEngine();
    if (!engine || this.asking.conflicts) return;
    const open = await this.serially(() => engine.openConflicts());
    this.conflicts = open.length;
    this.renderStatus();
    if (open.length === 0) {
      new Notice("There are no conflicts to settle.");
      return;
    }
    this.asking.conflicts = true;
    new ConflictModal(
      this.app,
      open,
      (conflict, keep) => {
        void this.run(() => engine.settleConflict(conflict, keep));
      },
      () => {
        this.asking.conflicts = false;
      },
    ).open();
  }

  showFiles(): void {
    new FilesModal(this.app, this.issues, this.localOnly).open();
  }

  /** Check the address and app password; say plainly what is wrong. */
  async checkConnection(): Promise<string> {
    if (!this.connected())
      return "Enter your brain's address and an app password first.";
    try {
      const drive = this.drive();
      const { writable } = await drive.check();
      if (!(await drive.supportsSync())) return TOO_OLD;
      return writable
        ? "Connected. This app password can read and save."
        : "Connected, but this app password can only read. Create one that may save changes in your brain's Drive settings.";
    } catch (error) {
      if (error instanceof DriveAuthError) {
        return "Your brain did not accept this username and password.";
      }
      if (error instanceof DriveMissingError) {
        return "There is no drive at this address. Check the address, and that the drive is turned on for this brain.";
      }
      if (error instanceof DriveOfflineError) {
        return "Your brain cannot be reached. Check the address and your connection.";
      }
      if (error instanceof DriveUnavailableError) {
        return "Your brain is not answering for now. Try again in a minute.";
      }
      throw error;
    }
  }

  /** Open the brain in the browser, where the person confirms the connection. */
  startConnect(): void {
    const origin = originOf(this.config.address);
    if (origin === undefined) {
      new Notice(
        "Enter your brain's address in the Rizom Brain settings first.",
      );
      return;
    }
    const state = randomState();
    this.pendingConnect = { state, origin };
    window.open(connectUrl(origin, state));
    // Before the first Connect there is no password to ask the brain with,
    // so an older brain cannot be told from here: say what to look for.
    new Notice(
      `Your brain's Drive page is opening in the browser. Choose Connect Obsidian there. If the page shows no such card, your brain is older than version ${MIN_BRAIN_VERSION}, which this plugin needs.`,
      15_000,
    );
  }

  /** The brain handed back a new app password for the Connect this vault opened. */
  private async finishConnect(params: ObsidianProtocolData): Promise<void> {
    const accepted = acceptConnect(
      this.pendingConnect,
      params,
      this.config.address,
    );
    if (!accepted) {
      new Notice(
        "This connection link does not answer a Connect from this vault for this brain, so it was ignored.",
      );
      return;
    }
    this.pendingConnect = undefined;
    await this.updateSettings(accepted);
    // The settings are usually open during Connect: show what was saved.
    this.settingTab?.display();
    new Notice("Connected to your brain.");
    await this.syncNow();
  }
}

class RizomBrainSettingTab extends PluginSettingTab {
  private readonly plugin: RizomBrainPlugin;

  constructor(app: App, plugin: RizomBrainPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  override hide(): void {
    this.plugin.settingsClosed();
  }

  override display(): void {
    const { containerEl, plugin } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Brain address")
      .setDesc("The address of your brain, for example yourname.rizom.ai.")
      .addText((text) =>
        text
          .setPlaceholder("yourname.rizom.ai")
          .setValue(plugin.config.address)
          .onChange((value) => void plugin.updateSettings({ address: value })),
      );

    new Setting(containerEl)
      .setName("Connect")
      .setDesc(
        "Opens your brain in the browser. Confirm there, and this vault gets its own app password.",
      )
      .addButton((button) =>
        button
          .setButtonText("Connect")
          .setCta()
          .onClick(() => plugin.startConnect()),
      );

    new Setting(containerEl)
      .setName("App password")
      .setDesc(
        "Filled in by Connect. You can also create an app password that may save changes in your brain's Drive settings and enter it here.",
      )
      .addText((text) =>
        text
          .setPlaceholder("Username")
          .setValue(plugin.config.username)
          .onChange(
            (value) => void plugin.updateSettings({ username: value.trim() }),
          ),
      )
      .addText((text) => {
        text.inputEl.type = "password";
        text
          .setPlaceholder("Password")
          .setValue(plugin.config.password)
          .onChange(
            (value) => void plugin.updateSettings({ password: value.trim() }),
          );
      });

    const check = new Setting(containerEl)
      .setName("Check the connection")
      .addButton((button) =>
        button.setButtonText("Check").onClick(async () => {
          check.setDesc("Checking…");
          check.setDesc(await plugin.checkConnection());
        }),
      );

    new Setting(containerEl)
      .setName("Sync after saving")
      .setDesc("Send a note to your brain a few seconds after you stop typing.")
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.config.syncOnSave)
          .onChange(
            (value) => void plugin.updateSettings({ syncOnSave: value }),
          ),
      );

    new Setting(containerEl)
      .setName("Marks in the file list")
      .setDesc(
        "A dot beside a file that is not in step with your brain: colored while it waits to sync, gray when it stays in this vault only, red when it is in conflict or your brain refused it.",
      )
      .addToggle((toggle) =>
        toggle.setValue(plugin.config.showMarks).onChange((value) => {
          void plugin
            .updateSettings({ showMarks: value })
            .then(() => plugin.settingsMarksChanged());
        }),
      );

    new Setting(containerEl)
      .setName("Related across connected brains")
      .setDesc(
        "The related panel also asks the brains yours is connected with what they hold near the open note: after two seconds on the note, and once until you save it. Only the note's title and opening are sent, never the whole note.",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.config.relatedOtherBrains)
          .onChange(
            (value) =>
              void plugin.updateSettings({ relatedOtherBrains: value }),
          ),
      );

    new Setting(containerEl)
      .setName("Compare everything every")
      .setDesc(
        "Changes in your brain arrive as they happen. This full comparison catches anything missed, and runs every five minutes at most while your brain cannot be asked for changes.",
      )
      .addDropdown((dropdown) =>
        dropdown
          .addOptions({
            "5": "5 minutes",
            "15": "15 minutes",
            "30": "30 minutes",
            "60": "hour",
          })
          .setValue(String(plugin.config.intervalMinutes))
          .onChange(
            (value) =>
              void plugin.updateSettings({ intervalMinutes: Number(value) }),
          ),
      );

    new Setting(containerEl)
      .setName("Templates, dropdowns and tables")
      .setDesc(
        "The brain's templates, field definitions and table views are in _obsidian/. Templates work from Obsidian's Templates; tables open as Bases. For dropdowns on fields like status, install the Metadata Menu plugin and set its class files path to _obsidian/fileClasses.",
      );

    new Setting(containerEl)
      .setName("Pasted images")
      .setDesc(
        "Your brain keeps images in the image folder. To have pasted images go there, set Files and links → Default location for new attachments to “In the folder specified below” and enter image.",
      );

    new Setting(containerEl)
      .setName("Sync now")
      .addButton((button) =>
        button.setButtonText("Sync now").onClick(() => void plugin.syncNow()),
      )
      .addButton((button) =>
        button
          .setButtonText("Files that are not synced")
          .onClick(() => plugin.showFiles()),
      );
  }
}
