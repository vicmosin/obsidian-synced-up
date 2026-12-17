# Synced Up

Reliable two-way sync between an Obsidian vault and a Dropbox folder, designed for
**Obsidian on iOS** (also works on Android and desktop). On a Mac you can keep using the
official Dropbox client; this plugin syncs the same folder from the phone.

![Synced Up: edits flow between iPhone and Mac through Dropbox, and conflicting edits keep both versions](docs/how-it-works.gif)

## How it stays reliable

| Problem in other sync plugins | What this plugin does |
| --- | --- |
| Compares modification times, which iOS and Dropbox change freely → phantom changes, missed edits | Compares **content** using Dropbox's own `content_hash`, computed locally |
| Re-lists the whole Dropbox folder every time | Uses Dropbox **incremental cursors**: only changes since the last sync are fetched |
| Can't tell "deleted here" from "created there" | Remembers the last agreed version of every file (**three-way comparison**) |
| Overwrites the other side's edits | Uploads are **conditional on the revision we saw** (`strict_conflict`); if Dropbox changed meanwhile, the file is retried next sync |
| Conflicts → errors or lost text | **Both versions are kept**: `Note (conflict iPhone 2026-11-06 0905).md` |
| A bug or empty vault wipes Dropbox | **Asks before deleting** more than N files and refuses to mirror an empty vault; local deletions go to `.trash` |
| iOS kills the app mid-sync → broken state | State is checkpointed during the sync and written atomically; an interrupted run just continues |
| Cyrillic / accented names duplicated or failing | Unicode-normalized (NFC) and case-insensitive matching, ASCII-safe API headers |

Files that are already identical on both sides (e.g. a vault previously downloaded
by another app) are recognised by content and **not transferred again**.

## Screenshots

| | |
| --- | --- |
| ![Edited on two devices: both versions are kept side by side](docs/screenshots/conflict-both-versions-kept.png) | ![Sync preview: what will be downloaded, uploaded, kept as a conflict or deleted](docs/screenshots/sync-preview.png) |
| **Both versions kept** when a note changed in two places | **Preview** every change before it happens |
| ![Settings: connected account, sync status, Dropbox folder, when to sync](docs/screenshots/settings.png) | ![Choosing the Dropbox folder that holds the vault](docs/screenshots/choose-dropbox-folder.png) |
| **Settings**: account, sync status, folder, when to sync | **Pick the Dropbox folder** your vault already lives in |

![Obsidian's mobile interface: sync result, the sync button in the note header, and the settings](docs/screenshots/iphone.png)

*Obsidian's mobile interface, as on iPhone: the sync result, the ↻ button in the note header, and the settings.*

## Modes

- **Manual** — sync only when you tap the ribbon button or run *Sync now*.
- **Automatic** — on startup, when you return to the app, a few seconds after you stop
  editing, and every N minutes.

You can start a sync from:

- the **↻ button in the header** of any open note (can be turned off in settings),
- **Sync with Dropbox** in a note's **⋯** menu,
- the **Sync** row at the top of the plugin settings,
- the command palette (*Synced Up: Sync now*), which you can also add to the mobile
  toolbar,
- the ribbon, on desktop.

*Preview* (*Preview sync (dry run)* in the command palette) shows exactly what would be downloaded, uploaded, deleted or
treated as a conflict, without changing anything. *Show sync log* shows what happened
(with a Copy button for bug reports).

## Setup

1. Install the plugin: Settings → *Community plugins* → **Browse**, search for
   *Synced Up*, then **Install** and **Enable**. Or open it directly:
   [obsidian.md/plugins?id=synced-up](https://obsidian.md/plugins?id=synced-up).
2. Settings → *Synced Up* → **Connect**, sign in to Dropbox and press **Allow**.
   If you are not returned to Obsidian automatically, use **Connect with code** and paste
   the code Dropbox shows.
3. **Dropbox folder**: tap **Choose…** and select the folder holding your vault (or
   create a new one there). The plugin never creates the folder on its own, so a typo
   cannot end up as a new folder with a copy of your vault.
4. Run **Preview sync** once to check the plan, then **Sync now**.

No Dropbox developer account or app registration is needed. Sign-in uses OAuth with
PKCE, so the plugin contains no secret: the built-in app key only identifies the app,
and access is granted solely by you on Dropbox's own page. You can revoke it any time at
<https://www.dropbox.com/account/connected_apps>.

### Using your own Dropbox app (optional)

1. <https://www.dropbox.com/developers/apps> → **Create app** → **Scoped access** →
   **Full Dropbox**.
2. **Permissions**: enable `files.metadata.read`, `files.metadata.write`,
   `files.content.read`, `files.content.write`, then **Submit**.
3. **Settings → Redirect URIs**: add `obsidian://synced-up-auth`.
4. Paste its **App key** into *Advanced → Custom Dropbox app key*.

## What is synced

Everything in the vault except the patterns in *Excluded paths* (default: `.trash/`,
`.DS_Store`, temp files). The `.obsidian` folder is **not** synced by default, because a
phone and a computer usually want different settings and plugins. Per-device files
(`workspace.json`, `workspace-mobile.json`) and this plugin's own folder (state, tokens,
log) are never synced.

When you do sync `.obsidian`, other plugins (`.obsidian/plugins/`) are still left out
unless you also turn on *Also sync plugins*. Plugin code runs with full access on every
device, so only turn that on if nobody else can write to the Dropbox folder.

## Accounts and network use

- **A Dropbox account is required.** The plugin syncs your vault with a folder in it.
- **Network use:** the plugin connects only to Dropbox (`www.dropbox.com` to sign in,
  `api.dropboxapi.com` and `content.dropboxapi.com` to list, download, upload and delete
  files in the folder you chose). That is the whole point of the plugin: without it there is
  nothing to sync with.
- No other services, no telemetry, no ads, no payment.

## Privacy and security

- No server: the plugin talks only to Dropbox's API, directly from your device. No analytics.
- Dropbox tokens are kept in Obsidian's secret storage (Obsidian 1.11.4+), outside the
  vault; older versions keep them in the plugin's `data.json`.
- *Disconnect* revokes the tokens at Dropbox, not just on the device.
- Full policy: <https://vicmosin.github.io/obsidian-synced-up/privacy.html>
- Release files (`main.js`, `manifest.json`, `styles.css`) are built by GitHub Actions with
  signed build provenance. To check a download:
  `gh attestation verify main.js --repo vicmosin/obsidian-synced-up`.

## Development

```bash
npm install
npm test        # unit + scenario tests against an in-memory Dropbox
npm run build   # main.js
```

The sync logic is independent of Obsidian:

- `src/sync/plan.ts`: pure three-way decision per file (the table in `decide`)
- `src/sync/engine.ts`: fetch remote delta → scan vault → plan → execute with checkpoints
- `src/dropbox/`: Dropbox HTTP API client and PKCE auth
- `src/obsidian/`: vault adapter, state file, settings and UI
- `docs/`: website and privacy policy (GitHub Pages); `assets/icon.svg` is the icon source
- `scripts/readme-animation/`: the README animation, made with [Remotion](https://www.remotion.dev)
  (`cd scripts/readme-animation && npm install && npm run render`; `npm run studio` to edit it live)

To release, bump `version` in `manifest.json`, `package.json` and `versions.json`
and merge to `main`. GitHub Actions then builds and publishes the release, and Obsidian
offers it as an update.

## Disclaimer

Synced Up is an independent project and is not affiliated with or endorsed by Dropbox, Inc.

## License

MIT
