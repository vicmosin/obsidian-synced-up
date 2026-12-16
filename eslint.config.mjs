// The rules Obsidian's community directory checks plugins with.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  // Not plugin code: build output and script, tests (run in Node), the website, the icon
  // source and the README animation (scripts/, which the directory scanner skips too).
  globalIgnores(["node_modules", "main.js", "esbuild.config.mjs", "tests", "docs", "assets", "scripts/readme-animation"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.*"] } },
    },
  },
]);
