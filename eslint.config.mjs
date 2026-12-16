// The rules Obsidian's community directory checks plugins with.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  // Build output, build script, tests (run in Node) and the website are not plugin code.
  globalIgnores(["node_modules", "main.js", "esbuild.config.mjs", "tests", "docs", "assets", "scripts"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.*"] } },
    },
  },
]);
