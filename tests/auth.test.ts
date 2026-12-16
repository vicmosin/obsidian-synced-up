import { describe, expect, it } from "vitest";
import { authorizeUrl, createPkce } from "../src/dropbox/auth";

describe("auth", () => {
  it("creates a fresh random state with every PKCE pair", async () => {
    const a = await createPkce();
    const b = await createPkce();
    expect(a.state).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(a.state).not.toBe(b.state);
  });

  it("sends state only with the redirect flow", () => {
    const withRedirect = new URL(authorizeUrl("key", "ch", true, "st"));
    expect(withRedirect.searchParams.get("state")).toBe("st");
    expect(withRedirect.searchParams.get("redirect_uri")).toBe("obsidian://synced-up-auth");
    const code = new URL(authorizeUrl("key", "ch", false, "st"));
    expect(code.searchParams.has("state")).toBe(false);
  });
});
