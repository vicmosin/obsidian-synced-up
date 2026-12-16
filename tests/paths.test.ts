import { describe, expect, it } from "vitest";
import { buildExcludes, conflictPath, fromRemotePath, isSafeRelPath, normalizeRoot, pathKey, PathFilter, toRemotePath } from "../src/sync/paths";

describe("paths", () => {
  it("treats NFD and NFC Cyrillic names as the same file", () => {
    const nfd = "Дневник/Мой день.md".normalize("NFD");
    expect(nfd).not.toBe("Дневник/Мой день.md");
    expect(pathKey(nfd)).toBe(pathKey("дневник/мой день.md"));
  });
  it("maps between remote and vault paths", () => {
    expect(toRemotePath("/Obsidian/Diary/", "a/b.md")).toBe("/Obsidian/Diary/a/b.md");
    expect(toRemotePath("", "a.md")).toBe("/a.md");
    expect(fromRemotePath("/Obsidian/Diary", "/obsidian/diary/A/b.md")).toBe("A/b.md");
    expect(fromRemotePath("/Obsidian/Diary", "/Obsidian/Other/x.md")).toBeNull();
    expect(fromRemotePath("/Obsidian/Diary", "/Obsidian/DiaryX/x.md")).toBeNull();
  });
  it("builds conflict names", () => {
    expect(conflictPath("a/Note.md", new Date(2026, 10, 6, 9, 5), "iPhone")).toBe(
      "a/Note (conflict iPhone 2026-11-06 0905).md",
    );
  });
  it("filters with globs", () => {
    const f = new PathFilter([".trash/", ".obsidian/workspace*.json", "*.tmp", "# comment", ".DS_Store"]);
    expect(f.excluded(".trash/old.md")).toBe(true);
    expect(f.excluded(".obsidian/workspace-mobile.json")).toBe(true);
    expect(f.excluded(".obsidian/app.json")).toBe(false);
    expect(f.excluded("deep/x.tmp")).toBe(true);
    expect(f.excluded("sub/.DS_Store")).toBe(true);
    expect(f.excluded("notes/today.md")).toBe(false);
  });
  it("normalizes the Dropbox folder setting", () => {
    expect(normalizeRoot("")).toBe("");
    expect(normalizeRoot("  ")).toBe("");
    expect(normalizeRoot("/")).toBe("/");
    expect(normalizeRoot("Obsidian/Diary/")).toBe("/Obsidian/Diary");
    expect(normalizeRoot("//Obsidian//Diary")).toBe("/Obsidian/Diary");
  });

  it("rejects relative paths that could leave the vault", () => {
    for (const ok of ["a.md", "dir/b.md", "..notes.md", "a/..b/c.md", ".obsidian/app.json"]) expect(isSafeRelPath(ok)).toBe(true);
    for (const bad of ["", "../x.md", "a/../../x.md", "a/./b.md", "a/..", ".", "/abs.md", "a//b.md", "C:/x.md", "a\\..\\x.md", "a\u0000b.md"])
      expect(isSafeRelPath(bad), bad).toBe(false);
    expect(fromRemotePath("/Obsidian/Diary", "/Obsidian/Diary/../Secret/x.md")).toBeNull();
  });
  it("never syncs plugin code unless explicitly allowed", () => {
    const base = { configDir: ".obsidian", pluginDir: ".obsidian/plugins/synced-up", excludes: "" };
    const onlyConfig = new PathFilter(buildExcludes({ ...base, syncConfigDir: true, syncPlugins: false }));
    expect(onlyConfig.excluded(".obsidian/app.json")).toBe(false);
    expect(onlyConfig.excluded(".obsidian/plugins/evil/main.js")).toBe(true);
    expect(onlyConfig.excluded(".OBSIDIAN/Plugins/evil/main.js")).toBe(true);
    const withPlugins = new PathFilter(buildExcludes({ ...base, syncConfigDir: true, syncPlugins: true }));
    expect(withPlugins.excluded(".obsidian/plugins/other/main.js")).toBe(false);
    expect(withPlugins.excluded(".obsidian/plugins/synced-up/data.json")).toBe(true);
    const none = new PathFilter(buildExcludes({ ...base, syncConfigDir: false, syncPlugins: true }));
    expect(none.excluded(".obsidian/app.json")).toBe(true);
    expect(none.excluded(".obsidian/plugins/other/main.js")).toBe(true);
  });
});
