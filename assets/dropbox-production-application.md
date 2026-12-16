# Dropbox production application (draft)

App Console → *Synced Up* → Settings → **Apply for production**. Before applying:

- [ ] Branding tab: upload `docs/icon-64.png` and `docs/icon-256.png` (re-render other
      sizes with `rsvg-convert -w N -h N assets/icon.svg -o icon-N.png`).
- [ ] Branding tab: website `https://vicmosin.github.io/obsidian-synced-up/`,
      privacy policy `https://vicmosin.github.io/obsidian-synced-up/privacy.html`.
- [ ] Permissions tab: only `account_info.read`, `files.metadata.read`,
      `files.metadata.write`, `files.content.read`, `files.content.write` enabled.
- [ ] Redirect URI `obsidian://synced-up-auth` registered; "Allow public clients (Implicit
      Grant & PKCE)" enabled.
- [ ] Dropbox only reviews apps with 50+ linked users. Before that, use the
      "Request early review" field.

## How does your app use the Dropbox API?

Synced Up is an open-source plugin for the note-taking app Obsidian
(https://github.com/vicmosin/obsidian-synced-up). It keeps a local Obsidian vault on the
user's phone or computer in two-way sync with one Dropbox folder the user chooses. Most
users run the Dropbox desktop app on their computer and use Synced Up on iPhone/iPad,
where no Dropbox client can sync a folder into Obsidian's sandbox.

Calls, all made directly from the user's device (there is no server):

- `files/list_folder` + `/continue` (recursive, with cursor) to track changes in the chosen folder;
  non-recursive listing to let the user browse to and pick the folder.
- `files/download`, `files/upload`, `files/upload_session/*` to transfer changed files.
  Uploads use `update` mode with the last seen revision and `strict_conflict`, so a user's
  edits on another device are never overwritten.
- `files/delete_v2` with `parent_rev` for files the user deleted locally (large deletions
  require the user's confirmation).
- `files/create_folder_v2`, only when the user creates a new folder in the folder picker.
- `users/get_current_account` to show which account is connected.
- `auth/token/revoke` when the user disconnects.

Authentication is OAuth 2 code flow with PKCE and offline refresh tokens; the plugin
contains no app secret. Tokens are kept on the device (Obsidian secret storage).

## Why Full Dropbox instead of App folder?

Users sync a vault that already exists in their Dropbox and is shared with the Dropbox
desktop app on their computer (for example `/Notes/MyVault`). With App folder access the
vault would have to be moved into `/Apps/Synced Up/`, which breaks the user's existing
desktop setup, other tools that use the same folder, and shared folders. The plugin only
ever reads and writes inside the single folder the user selects; the only access outside
it is listing folder names while the user browses to choose that folder.
