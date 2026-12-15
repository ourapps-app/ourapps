import { afterEach, describe, expect, it, vi } from "vitest";
import index from "../index.html?raw";
import { setTheme } from "./theme.js";

afterEach(() => vi.unstubAllGlobals());

describe("automatic device appearance", () => {
  it("provides light and dark browser colours before the application loads", () => {
    expect(index).toContain('content="#ffffff" media="(prefers-color-scheme: light)"');
    expect(index).toContain('content="#101722" media="(prefers-color-scheme: dark)"');
  });

  it("changes the page role without overriding the device's appearance", () => {
    const robots = { content: "" }, light = { content: "#ffffff" };
    const document = {
      documentElement: { dataset: {} as Record<string, string> },
      title: "",
      querySelector: vi.fn((selector: string) => selector.includes("robots") ? robots : light),
    };
    vi.stubGlobal("document", document);
    const storage = { getItem: vi.fn(), setItem: vi.fn() };
    vi.stubGlobal("localStorage", storage);
    setTheme("dev", "Your apps");
    expect(document.documentElement.dataset).toEqual({ theme: "dev" });
    expect(document.title).toBe("Your apps");
    expect(robots.content).toBe("noindex, nofollow");
    expect(light.content).toBe("#f5f7fb");
    setTheme("store", "ourapps", true);
    expect(light.content).toBe("#ffffff");
    expect(robots.content).toBe("index, follow");
    expect(document.querySelector.mock.calls.at(-1)?.[0]).toContain('(prefers-color-scheme: light)');
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
