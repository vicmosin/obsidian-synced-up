import { App, Notice, PluginSettingTab, requireApiVersion, Setting, type SettingDefinitionItem } from "obsidian";
import type SyncedUpPlugin from "../main";
import { markDestructive } from "./ui";

/** One settings row: name and description also feed Obsidian's settings search. */
interface Row {
  name: string;
  desc?: string;
  visible?: () => boolean;
  /** Adds the row's controls; name and description are already set. */
  render: (setting: Setting) => void;
}

interface Section {
  heading: string;
  rows: Row[];
}

/**
 * The settings screen is described once, as sections of rows. Obsidian 1.13+
 * renders it from getSettingDefinitions() (and indexes it for search); older
 * versions call display(), which draws the same rows by hand.
 */
export class SettingsTab extends PluginSettingTab {
  private statusEl: HTMLElement | null = null;

  constructor(app: App, private readonly plugin: SyncedUpPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.sections().map((section) => ({
      type: "group",
      heading: section.heading,
      items: section.rows.map((row) => ({
        name: row.name,
        desc: row.desc,
        visible: row.visible,
        render: (setting: Setting) => fill(setting, row),
      })),
    }));
  }

  /** Obsidian before 1.13. */
  display(): void {
    this.draw();
  }

  /** Re-render after a change that alters which rows or labels are shown. */
  redraw(): void {
    if (requireApiVersion("1.13.0")) {
      this.update();
    } else {
      this.draw();
    }
  }

  /** Updates just the status line, so a sync finishing never re-renders inputs. */
  refreshStatus(): void {
    this.statusEl?.setText(this.plugin.statusLine());
  }

  private draw(): void {
    const { containerEl } = this;
    containerEl.empty();
    for (const section of this.sections()) {
      new Setting(containerEl).setName(section.heading).setHeading();
      for (const row of section.rows) {
        if (row.visible && !row.visible()) continue;
        fill(new Setting(containerEl), row);
      }
    }
  }

  private sections(): Section[] {
    const s = this.plugin.settings;
    const connected = (): boolean => !!s.tokens;
    const ready = (): boolean => connected() && !!s.remoteRoot;
    const auto = (): boolean => s.mode === "auto";

    return [
      {
        heading: "Dropbox",
        rows: [
          {
            name: connected() ? `Connected${s.accountName ? `: ${s.accountName}` : ""}` : "Not connected",
            desc: connected() ? undefined : "“Connect” returns to Obsidian automatically. If that does not work, use “Connect with code”.",
            render: (row) => {
              if (connected()) {
                row.addButton((b) =>
                  markDestructive(b.setButtonText("Disconnect")).onClick(async () => {
                    await this.plugin.disconnect();
                    this.redraw();
                  }),
                );
              } else {
                row
                  .addButton((b) => b.setButtonText("Connect").setCta().onClick(() => this.plugin.startAuth(true)))
                  .addButton((b) => b.setButtonText("Connect with code").onClick(() => this.plugin.startAuth(false)));
              }
            },
          },
          {
            name: "Sync",
            desc: "Preview what would change, or sync now.",
            render: (row) => {
              if (ready()) {
                this.statusEl = row.descEl;
                this.refreshStatus();
              } else {
                this.statusEl = null;
                row.setDesc(connected() ? "Choose the Dropbox folder below first." : "Connect to Dropbox first.");
              }
              row
                .addButton((b) =>
                  b
                    .setButtonText("Preview")
                    .setTooltip("Show what would be downloaded, uploaded or deleted, without changing anything")
                    .setDisabled(!ready())
                    .onClick(() => void this.plugin.preview()),
                )
                .addButton((b) =>
                  b
                    .setButtonText("Sync now")
                    .setCta()
                    .setDisabled(!ready())
                    .onClick(() => void this.plugin.sync("manual")),
                );
            },
          },
          {
            name: "Sync button in note header",
            desc: "Adds a ↻ button next to the note's other buttons. “Sync with Dropbox” is also in each note's ⋯ menu.",
            render: (row) =>
              row.addToggle((t) =>
                t.setValue(s.showHeaderButton).onChange(async (v) => {
                  s.showHeaderButton = v;
                  await this.plugin.saveSettings();
                  this.plugin.refreshHeaderButtons();
                }),
              ),
          },
          {
            name: "Dropbox folder",
            desc: "The Dropbox folder that holds this vault, e.g. /Obsidian/Diary. Changing it resets sync state.",
            render: (row) =>
              row
                .addText((t) => {
                  t.setPlaceholder("/Obsidian/MyVault").setValue(s.remoteRoot);
                  // Save when editing is finished, not on every keystroke: a half-typed
                  // path must never become the sync folder.
                  t.inputEl.addEventListener("change", () => void this.plugin.setRemoteRoot(t.getValue()));
                })
                .addButton((b) =>
                  b
                    .setButtonText("Choose…")
                    .setDisabled(!connected())
                    .setTooltip(connected() ? "Browse your Dropbox" : "Connect to Dropbox first")
                    .onClick(() => this.plugin.pickRemoteFolder()),
                ),
          },
        ],
      },
      {
        heading: "When to sync",
        rows: [
          {
            name: "Mode",
            desc: "Manual: only when you tap the sync button. Automatic: on startup, on return to the app, after edits and periodically.",
            render: (row) =>
              row.addDropdown((d) =>
                d
                  .addOption("manual", "Manual")
                  .addOption("auto", "Automatic")
                  .setValue(s.mode)
                  .onChange(async (v) => {
                    s.mode = v === "auto" ? "auto" : "manual";
                    await this.plugin.saveSettings();
                    this.redraw();
                  }),
              ),
          },
          {
            name: "Sync on startup and when returning to the app",
            visible: auto,
            render: (row) =>
              row.addToggle((t) =>
                t.setValue(s.syncOnStartup).onChange(async (v) => {
                  s.syncOnStartup = v;
                  await this.plugin.saveSettings();
                }),
              ),
          },
          {
            name: "Sync after edits (seconds)",
            desc: "Waits until you stop typing. 0 = off.",
            visible: auto,
            render: (row) =>
              row.addText((t) =>
                t.setValue(String(s.syncAfterEditSeconds)).onChange(async (v) => {
                  s.syncAfterEditSeconds = Math.max(0, Number(v) || 0);
                  await this.plugin.saveSettings();
                }),
              ),
          },
          {
            name: "Periodic sync (minutes)",
            desc: "0 = off.",
            visible: auto,
            render: (row) =>
              row.addText((t) =>
                t.setValue(String(s.intervalMinutes)).onChange(async (v) => {
                  s.intervalMinutes = Math.max(0, Number(v) || 0);
                  await this.plugin.saveSettings();
                }),
              ),
          },
        ],
      },
      {
        heading: "What to sync",
        rows: [
          {
            name: `Sync ${this.app.vault.configDir} folder`,
            desc: "Settings, themes and snippets. Off by default: phones and computers usually want different settings.",
            render: (row) =>
              row.addToggle((t) =>
                t.setValue(s.syncConfigDir).onChange(async (v) => {
                  s.syncConfigDir = v;
                  await this.plugin.saveSettings();
                  this.redraw();
                }),
              ),
          },
          {
            name: "Also sync plugins",
            desc: "Installs plugin code from Dropbox on this device. Only turn on if nobody else can write to this Dropbox folder (for example, it is not shared): a plugin placed there would run here with full access.",
            visible: () => s.syncConfigDir,
            render: (row) =>
              row.addToggle((t) =>
                t.setValue(s.syncPlugins).onChange(async (v) => {
                  s.syncPlugins = v;
                  await this.plugin.saveSettings();
                }),
              ),
          },
          {
            name: "Excluded paths",
            desc: "One pattern per line. * matches within a folder, ** across folders; a folder pattern excludes its contents.",
            render: (row) =>
              row.addTextArea((t) => {
                t.setValue(s.excludes).onChange(async (v) => {
                  s.excludes = v;
                  await this.plugin.saveSettings();
                });
                t.inputEl.rows = 6;
              }),
          },
        ],
      },
      {
        heading: "Safety",
        rows: [
          {
            name: "Ask before deleting more than",
            desc: "If one sync would delete more files than this, it stops and asks.",
            render: (row) =>
              row.addText((t) =>
                t.setValue(String(s.maxDeletes)).onChange(async (v) => {
                  s.maxDeletes = Math.max(0, Number(v) || 0);
                  await this.plugin.saveSettings();
                }),
              ),
          },
          {
            name: "Device name",
            desc: "Used in conflict file names.",
            render: (row) =>
              row.addText((t) =>
                t.setValue(s.deviceLabel).onChange(async (v) => {
                  s.deviceLabel = v.trim() || "device";
                  await this.plugin.saveSettings();
                }),
              ),
          },
          {
            name: "Reset sync state",
            desc: "Forgets what was synced before. Safe: identical files are matched by content, differing ones become conflicts, nothing is deleted.",
            render: (row) =>
              row.addButton((b) =>
                b.setButtonText("Reset").onClick(async () => {
                  await this.plugin.resetState(true);
                  new Notice("Sync state reset");
                }),
              ),
          },
        ],
      },
      {
        heading: "Advanced",
        rows: [
          {
            name: "Custom Dropbox app key",
            desc: "Leave empty to use the built-in Synced Up app. Changing it disconnects Dropbox.",
            render: (row) =>
              row.addText((t) =>
                t.setPlaceholder("built-in").setValue(s.appKey).onChange(async (v) => {
                  const next = v.trim();
                  if (next === s.appKey) return;
                  // Disconnect first: revoking needs the key the tokens were issued for.
                  if (s.tokens) await this.plugin.disconnect();
                  s.appKey = next;
                  await this.plugin.saveSettings();
                }),
              ),
          },
        ],
      },
    ];
  }
}

function fill(setting: Setting, row: Row): void {
  setting.setName(row.name);
  if (row.desc) setting.setDesc(row.desc);
  row.render(setting);
}
