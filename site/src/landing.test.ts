import { afterEach, describe, expect, it, vi } from "vitest";
import { whoAmI, type Me } from "./api.js";
import { landing } from "./pages/public.js";

vi.mock("./api.js", async original => ({ ...await original<typeof import("./api.js")>(), whoAmI: vi.fn() }));
vi.mock("./theme.js", () => ({ setTheme: vi.fn() }));
afterEach(() => vi.clearAllMocks());

function root(): HTMLElement {
  return { innerHTML: "", querySelectorAll: () => [] } as unknown as HTMLElement;
}

describe("Shared Tiles landing page", () => {
  it("keeps real sign-in and example actions with the approved hierarchy", async () => {
    vi.mocked(whoAmI).mockResolvedValue(null);
    const element = root();
    await landing(element);
    expect(element.innerHTML).toContain("Your apps.");
    expect(element.innerHTML).toContain("Your people.");
    expect(element.innerHTML).toContain('href="/api/auth/github"');
    expect(element.innerHTML).toContain('href="/example"');
    expect(element.innerHTML).toContain('href="/example/poker-night"');
    expect(element.innerHTML).toContain('id="how"');
    expect(element.innerHTML).toContain("store-landing");
    expect(element.innerHTML).toContain("<main>");
    expect(element.innerHTML).not.toContain("appearance-toggle");
    expect(element.innerHTML).not.toContain("data-demo");
  });

  it("offers the existing console to signed-in developers", async () => {
    vi.mocked(whoAmI).mockResolvedValue({ developer: { displayName: "Example owner", githubLogin: "example" } } as Me);
    const element = root();
    await landing(element);
    expect(element.innerHTML).toContain("Open your console");
    expect(element.innerHTML).not.toContain('href="/api/auth/github"');
  });
});
