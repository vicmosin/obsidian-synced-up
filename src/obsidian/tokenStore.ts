import { requireApiVersion, type App } from "obsidian";

const SECRET_STORAGE_VERSION = "1.11.4";
import type { Tokens } from "../dropbox/auth";

/**
 * Where the Dropbox tokens live. On Obsidian 1.11.4+ that is the app's secret
 * storage, outside the vault, so tools that copy or sync the vault folder
 * (iCloud, git, Obsidian Sync) never carry the refresh token along. Older
 * versions fall back to the plugin's data.json.
 */
export class TokenStore {
  private readonly id: string;

  constructor(private readonly app: App) {
    // Secret IDs are app-wide; one per vault, so two vaults can use two accounts.
    this.id = `synced-up-dropbox-${fnv1a(app.vault.getName())}`;
  }

  /** Secret storage exists on this Obsidian version. */
  get secure(): boolean {
    return requireApiVersion(SECRET_STORAGE_VERSION);
  }

  load(): Tokens | null {
    if (!requireApiVersion(SECRET_STORAGE_VERSION)) return null;
    const raw = this.app.secretStorage.getSecret(this.id);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Tokens;
    } catch {
      return null;
    }
  }

  /** Returns false when secret storage is unavailable; the caller keeps tokens in data.json. */
  save(tokens: Tokens | null): boolean {
    if (!requireApiVersion(SECRET_STORAGE_VERSION)) return false;
    this.app.secretStorage.setSecret(this.id, tokens ? JSON.stringify(tokens) : "");
    return true;
  }
}

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}
