import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type LinkPage } from "./api.js";
import { deliveryChanged, installPage, storeRedirectUrl } from "./pages/public.js";

vi.mock("./api.js", async original => ({ ...await original<typeof import("./api.js")>(), api: vi.fn() }));
vi.mock("./theme.js", () => ({ setTheme: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const page = (storeRedirect: string | null, extra: Partial<LinkPage> = {}) => ({ linkId: "private", release: { version: "1.0" }, storeRedirect, ...extra }) as LinkPage;

describe("verified store navigation", () => {
  it("accepts only canonical public store destinations on actual share pages", () => {
    for (const url of ["https://apps.apple.com/gb/app/id123", "https://play.google.com/store/apps/details?id=com.example.app"]) {
      expect(storeRedirectUrl(page(url))).toBe(url);
      expect(storeRedirectUrl(page(url, { preview: true }))).toBeNull();
      expect(storeRedirectUrl(page(url, { linkId: null }))).toBeNull();
      expect(storeRedirectUrl(page(url, { release: null }))).toBeNull();
    }
  });

  it("cannot navigate back to a share page, another host or a store redirect service", () => {
    for (const url of ["/l/private", "https://ourapps.app/l/private", "https://example.com", "javascript:alert(1)", "https://apps.apple.com/redirect?url=https://example.com", "https://user:pass@apps.apple.com/gb/app/id123", "https://play.google.com/store/apps/details?id=com.example.app&url=elsewhere"]) {
      expect(storeRedirectUrl(page(url))).toBeNull();
    }
  });

  it("notices publication on the same link without changing the app version", () => {
    expect(deliveryChanged(page(null), page("https://apps.apple.com/gb/app/id123"))).toBe(true);
    expect(deliveryChanged(page(null), page(null))).toBe(false);
  });

  it("does not redirect a delayed response after navigation to another page", async () => {
    const location = { pathname: "/l/private", replace: vi.fn() };
    vi.stubGlobal("location", location);
    let resolve!: (value: LinkPage) => void;
    vi.mocked(api).mockReturnValueOnce(new Promise<LinkPage>(done => { resolve = done; }));
    const navigation = installPage({} as HTMLElement, "private");
    location.pathname = "/dev";
    resolve(page("https://apps.apple.com/gb/app/id123"));
    await navigation;
    expect(location.replace).not.toHaveBeenCalled();
  });

  it("does not let an earlier request replace a later visit to the same link", async () => {
    const location = { pathname: "/l/private", replace: vi.fn() };
    vi.stubGlobal("location", location);
    let resolve!: (value: LinkPage) => void;
    vi.mocked(api).mockReturnValueOnce(new Promise<LinkPage>(done => { resolve = done; }));
    const first = installPage({} as HTMLElement, "private");
    vi.mocked(api).mockResolvedValueOnce(page("https://apps.apple.com/gb/app/id456"));
    await installPage({} as HTMLElement, "private");
    resolve(page("https://apps.apple.com/gb/app/id123"));
    await first;
    expect(location.replace).toHaveBeenCalledExactlyOnceWith("https://apps.apple.com/gb/app/id456");
  });

  it("preserves the supported wait route when accepting a response", async () => {
    const location = { pathname: "/l/private/wait/build", replace: vi.fn() };
    vi.stubGlobal("location", location);
    vi.mocked(api).mockResolvedValueOnce(page("https://apps.apple.com/gb/app/id123"));
    await installPage({} as HTMLElement, "private");
    expect(location.replace).toHaveBeenCalledExactlyOnceWith("https://apps.apple.com/gb/app/id123");
  });
});
