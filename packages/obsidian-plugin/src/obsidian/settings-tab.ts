import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import type { RizomBrainSettings } from "./settings";

/** What the settings tab reads from the plugin and asks of it. */
export interface SettingsTabHost extends Plugin {
  readonly config: RizomBrainSettings;
  updateSettings(change: Partial<RizomBrainSettings>): Promise<void>;
  settingsMarksChanged(): void;
  settingsClosed(): void;
  startConnect(): void;
  checkConnection(): Promise<string>;
  syncNow(): Promise<void>;
  showFiles(): void;
}

export class RizomBrainSettingTab extends PluginSettingTab {
  private readonly plugin: SettingsTabHost;

  constructor(app: App, plugin: SettingsTabHost) {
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
