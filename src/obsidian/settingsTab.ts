import { App, Notice, PluginSettingTab, requireApiVersion, Setting, type SettingDefinitionItem } from "obsidian";
import type SyncedUpPlugin from "../main";
import type { Settings } from "./settings";
import { markDestructive } from "./ui";

/** One settings row: name, description and aliases also feed Obsidian's settings search. */
interface Row {
  name: string;
  desc?: string;
  aliases?: string[];
  visible?: () => boolean;
  /**
   * Adds the row's controls; name and description are already set. A returned
   * function is kept as cleanup; any other return value is ignored.
   */
  render: (setting: Setting) => unknown;
}

interface Section {
  heading: string;
  rows: Row[];
}

type NumberKey = "syncAfterEditSeconds" | "intervalMinutes" | "maxDeletes";
type ToggleKey = "syncOnStartup" | "syncPlugins";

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
        aliases: row.aliases,
        visible: row.visible,
        render: (setting: Setting) => renderRow(setting, row),
      })),
    }));
  }

  /** Obsidian before 1.13. */
  display(): void {
    this.draw();
  }

  /** Re-render after a change to labels or buttons (connected account, folder). */
  redraw(): void {
    if (requireApiVersion("1.13.0")) {
      this.update();
    } else {
      this.draw();
    }
  }

  /** Re-evaluate which rows are shown, without rebuilding the others. */
  private refreshVisibility(): void {
    if (requireApiVersion("1.13.0")) {
      this.refreshDomState();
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
        renderRow(new Setting(containerEl), row);
      }
    }
  }

  private sections(): Section[] {
    return [this.dropboxSection(), this.whenSection(), this.whatSection(), this.safetySection(), this.advancedSection()];
  }

  private get s(): Settings {
    return this.plugin.settings;
  }

  private connected(): boolean {
    return !!this.s.tokens;
  }

  private ready(): boolean {
    return this.connected() && !!this.s.remoteRoot;
  }

  private dropboxSection(): Section {
    const s = this.s;
    return {
      heading: "Dropbox",
      rows: [
        {
          name: this.connected() ? `Connected${s.accountName ? `: ${s.accountName}` : ""}` : "Not connected",
          desc: this.connected() ? undefined : "“Connect” returns to Obsidian automatically. If that does not work, use “Connect with code”.",
          aliases: ["account", "sign in", "disconnect"],
          render: (row) => {
            if (this.connected()) {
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
          // No search description: the row shows the live status line instead.
          name: "Sync",
          aliases: ["preview", "sync now", "dry run", "status"],
          render: (row) => {
            const ready = this.ready();
            if (ready) {
              this.statusEl = row.descEl;
              this.refreshStatus();
            } else {
              row.setDesc(this.connected() ? "Choose the Dropbox folder below first." : "Connect to Dropbox first.");
            }
            row
              .addButton((b) =>
                b
                  .setButtonText("Preview")
                  .setTooltip("Show what would be downloaded, uploaded or deleted, without changing anything")
                  .setDisabled(!ready)
                  .onClick(() => void this.plugin.preview()),
              )
              .addButton((b) =>
                b
                  .setButtonText("Sync now")
                  .setCta()
                  .setDisabled(!ready)
                  .onClick(() => void this.plugin.sync("manual")),
              );
            // Forget the status element once its row is torn down.
            return () => {
              if (this.statusEl === row.descEl) this.statusEl = null;
            };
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
                t.inputEl.addEventListener("change", () => {
                  void this.plugin.setRemoteRoot(t.getValue()).then(() => this.redraw());
                });
              })
              .addButton((b) =>
                b
                  .setButtonText("Choose…")
                  .setDisabled(!this.connected())
                  .setTooltip(this.connected() ? "Browse your Dropbox" : "Connect to Dropbox first")
                  .onClick(() => this.plugin.pickRemoteFolder()),
              ),
        },
      ],
    };
  }

  private whenSection(): Section {
    const s = this.s;
    const auto = (): boolean => s.mode === "auto";
    return {
      heading: "When to sync",
      rows: [
        {
          name: "Mode",
          desc: "Manual: only when you tap the sync button. Automatic: on startup, on return to the app, after edits and periodically.",
          aliases: ["automatic", "manual"],
          render: (row) =>
            row.addDropdown((d) =>
              d
                .addOption("manual", "Manual")
                .addOption("auto", "Automatic")
                .setValue(s.mode)
                .onChange(async (v) => {
                  s.mode = v === "auto" ? "auto" : "manual";
                  await this.plugin.saveSettings();
                  this.refreshVisibility();
                }),
            ),
        },
        { name: "Sync on startup and when returning to the app", visible: auto, render: (row) => this.toggle(row, "syncOnStartup") },
        {
          name: "Sync after edits (seconds)",
          desc: "Waits until you stop typing. 0 = off.",
          visible: auto,
          render: (row) => this.numberInput(row, "syncAfterEditSeconds"),
        },
        { name: "Periodic sync (minutes)", desc: "0 = off.", visible: auto, render: (row) => this.numberInput(row, "intervalMinutes") },
      ],
    };
  }

  private whatSection(): Section {
    const s = this.s;
    return {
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
                this.refreshVisibility();
              }),
            ),
        },
        {
          name: "Also sync plugins",
          desc: "Installs plugin code from Dropbox on this device. Only turn on if nobody else can write to this Dropbox folder (for example, it is not shared): a plugin placed there would run here with full access.",
          visible: () => s.syncConfigDir,
          render: (row) => this.toggle(row, "syncPlugins"),
        },
        {
          name: "Excluded paths",
          desc: "One pattern per line. * matches within a folder, ** across folders; a folder pattern excludes its contents.",
          aliases: ["ignore", "exclude"],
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
    };
  }

  private safetySection(): Section {
    const s = this.s;
    return {
      heading: "Safety",
      rows: [
        {
          name: "Ask before deleting more than",
          desc: "If one sync would delete more files than this, it stops and asks.",
          render: (row) => this.numberInput(row, "maxDeletes"),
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
    };
  }

  private advancedSection(): Section {
    const s = this.s;
    return {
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
                const wasConnected = !!s.tokens;
                if (wasConnected) await this.plugin.disconnect();
                s.appKey = next;
                await this.plugin.saveSettings();
                if (wasConnected) this.redraw();
              }),
            ),
        },
      ],
    };
  }

  /** A whole-number field; empty or invalid input counts as 0. */
  private numberInput(row: Setting, key: NumberKey): void {
    row.addText((t) =>
      t.setValue(String(this.s[key])).onChange(async (v) => {
        this.s[key] = Math.max(0, Number(v) || 0);
        await this.plugin.saveSettings();
      }),
    );
  }

  private toggle(row: Setting, key: ToggleKey): void {
    row.addToggle((t) =>
      t.setValue(this.s[key]).onChange(async (v) => {
        this.s[key] = v;
        await this.plugin.saveSettings();
      }),
    );
  }
}

function renderRow(setting: Setting, row: Row): (() => void) | undefined {
  setting.setName(row.name);
  if (row.desc) setting.setDesc(row.desc);
  const cleanup = row.render(setting);
  return typeof cleanup === "function" ? (cleanup as () => void) : undefined;
}
