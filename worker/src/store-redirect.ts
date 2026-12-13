import type { AppManifest } from "@my/store-shared";
import { Db, type AppRow } from "./db.js";
import type { Deps, Env } from "./env.js";
import { appleClient, projectDelivery } from "./flow.js";
import { googleClient } from "./google.js";
import { playUrl } from "./googleplay.js";
import { loadSecrets } from "./secrets.js";
import { loadManifest } from "./upstream.js";

type Device = { kind: "iphone" | "ipad" | "android" | "macos"; version: string; architecture?: "arm64" | "x64"; family?: "phone" | "tablet" };
type Listing = { url: string; minimumOsVersion: string; supportedDevices?: string[] };
const NONE = { ios: null, macos: null, tvos: null, iosOnMac: null };
export interface StoreRouting {
  destination: string | null;
  appStore: Record<"ios" | "macos" | "tvos", string | null>;
  googlePlay: { store: string | null; testing: null };
}

function atLeast(version: string, minimum: string): boolean {
  if (!/^\d+(\.\d+)*$/.test(version) || !/^\d+(\.\d+)*$/.test(minimum)) return false;
  const a = version.split(".").map(Number), b = minimum.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}

// Missing or conflicting device information keeps the install page.
export function storeDevice(request: Request): Device | null {
  const ua = request.headers.get("User-Agent") ?? "";
  if (/bot|crawler|spider|preview|headless|slurp|facebookexternalhit/i.test(ua)
      || /\bwv\b|FBAN|FBAV|Instagram|Bytedance|musical_ly|\bLine\/|\bGSA\//i.test(ua)
      || /prefetch|prerender/i.test(`${request.headers.get("Sec-Purpose")} ${request.headers.get("Purpose")}`)) return null;
  const ios = /(?:CPU(?: iPhone)? OS|iPhone OS) (\d+(?:_\d+)*)/.exec(ua);
  const hint = request.headers.get("Sec-CH-UA-Platform")?.replace(/"/g, "");
  if ((ios && hint && hint !== "iOS") || (/Android/.test(ua) && hint && hint !== "Android")) return null;
  if (ios && /Safari\/|CriOS\/|FxiOS\/|EdgiOS\//.test(ua) && !/Android|Windows|iPod/.test(ua)) {
    if (/iPad/.test(ua)) return { kind: "ipad", version: ios[1].replace(/_/g, ".") };
    if (/iPhone/.test(ua)) return { kind: "iphone", version: ios[1].replace(/_/g, ".") };
  }
  const android = /Android (\d+(?:\.\d+)*)/.exec(ua);
  if (android && /Chrome\//.test(ua) && !/iPhone|iPad|Windows|CrOS|TV|Watch|Wear|Silk|AFT/.test(ua)) {
    const version = request.headers.get("Sec-CH-UA-Platform-Version")?.replace(/"/g, "") ?? "";
    if (!/^\d+(\.\d+)*$/.test(version) || hint !== "Android") return null;
    return { kind: "android", version, family: /Mobile/.test(ua) ? "phone" : "tablet" };
  }
  if (/Macintosh/.test(ua) && !/iPad|iPhone|Android|Windows/.test(ua)
      && request.headers.get("Sec-CH-UA-Platform") === '"macOS"') {
    const architecture = request.headers.get("Sec-CH-UA-Arch");
    const version = request.headers.get("Sec-CH-UA-Platform-Version")?.replace(/"/g, "") ?? "";
    if (/^\d+(\.\d+)*$/.test(version) && (architecture === '"arm"' || architecture === '"x86"')) {
      return { kind: "macos", version, architecture: architecture === '"arm"' ? "arm64" : "x64" };
    }
  }
  return null;
}

async function smallText(response: Response): Promise<string | null> {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 512_000) return null;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

async function appleListing(deps: Deps, id: string, bundleId: string, version: string, country: string, mac: boolean): Promise<Listing | null> {
  if (!/^\d+$/.test(id)) return null;
  const query = new URLSearchParams({ id, country, entity: mac ? "macSoftware" : "software" });
  const body = await smallText(await deps.fetch(`https://itunes.apple.com/lookup?${query}`, { redirect: "manual", headers: { "Cache-Control": "no-cache" } }));
  if (!body) return null;
  const result = JSON.parse(body) as { results?: Record<string, unknown>[] };
  const item = result.results?.find(r => String(r.trackId) === id && r.bundleId === bundleId && r.version === version && r.kind === (mac ? "mac-software" : "software"));
  if (!item || typeof item.minimumOsVersion !== "string") return null;
  return {
    url: `https://apps.apple.com/${country}/app/id${id}`,
    minimumOsVersion: item.minimumOsVersion,
    supportedDevices: Array.isArray(item.supportedDevices) ? item.supportedDevices.filter((d): d is string => typeof d === "string") : undefined,
  };
}

async function playListing(deps: Deps, packageName: string, country: string): Promise<string | null> {
  const url = playUrl(packageName);
  const response = await deps.fetch(`${url}&gl=${country.toUpperCase()}`, { redirect: "manual", headers: { "Cache-Control": "no-cache" } });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return null;
      bytes += value.byteLength;
      if (bytes > 2_097_152) return null;
      text += decoder.decode(value, { stream: true });
      for (const [tag] of text.matchAll(/<link\b[^>]*>/gi)) {
        if (!/\brel=["']canonical["']/i.test(tag)) continue;
        const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1].replace(/&amp;/g, "&");
        if (!href) continue;
        const canonical = new URL(href);
        if (canonical.origin === "https://play.google.com" && canonical.pathname === "/store/apps/details" && canonical.searchParams.get("id") === packageName) return url;
      }
      text = text.slice(-4096);
    }
  } finally {
    await reader.cancel();
  }
}

export async function storeRouting(request: Request, env: Env, deps: Deps, app: AppRow): Promise<StoreRouting> {
  const result: StoreRouting = { destination: null, appStore: { ios: null, macos: null, tvos: null }, googlePlay: { store: null, testing: null } };
  result.destination = await publishedStoreDestination(request, env, deps, app, result);
  return result;
}

async function publishedStoreDestination(request: Request, env: Env, deps: Deps, app: AppRow, result: StoreRouting): Promise<string | null> {
  if (app.deliveryMode !== "stores") return null;
  const device = storeDevice(request);
  const country = String(request.cf?.country ?? request.headers.get("CF-IPCountry") ?? "").toLowerCase();
  if (!/^[a-z]{2}$/.test(country) || country === "xx") return null;
  try {
    const fetch = deps.fetch;
    const signal = AbortSignal.timeout(5_000);
    deps = { ...deps, fetch: (input, init) => fetch(input, { ...init, signal }) };
    const db = Db.from(env);
    const secrets = await loadSecrets(env, app.developerId, ["githubToken", "appleIssuerId", "appleKeyId", "applePrivateKey", "googleServiceAccount"], false);
    const source = await loadManifest(env, deps, app, secrets.githubToken);
    const targets = await db.appTargets(app.id);
    const manifest: AppManifest = projectDelivery(source, NONE, targets).manifest;
    const install = manifest.install;
    const mixed = Boolean(install.pwa || install.windows || install.tvos || install.macos?.packages.length);
    if (!install.ios && !install.android && !install.macos) return null;
    const listings: Partial<Record<"ios" | "macos", Listing>> = {};
    const unchanged: (() => Promise<boolean>)[] = [];
    for (const platform of ["ios", "macos"] as const) {
      if (!install[platform]) continue;
      const bundleId = platform === "ios" ? install.ios!.bundleId : install.macos!.testflight?.bundleId;
      const configured = await db.platformApp(app, platform);
      if (!bundleId || configured.bundleId !== bundleId || !configured.ascAppId) return null;
      const apple = appleClient(env, deps, secrets);
      const versions = await apple.appStoreVersions(configured.ascAppId, platform);
      const published = versions.filter(r => r.state === "READY_FOR_DISTRIBUTION");
      if (versions.length >= 50 || published.length !== 1 || !published[0].versionString) return null;
      const listing = await appleListing(deps, configured.ascAppId, bundleId, published[0].versionString, country, platform === "macos");
      if (!listing) return null;
      listings[platform] = listing;
      unchanged.push(async () => JSON.stringify(await db.platformApp(app, platform)) === JSON.stringify(configured));
    }
    let play: string | null = null;
    if (install.android) {
      if (!app.androidPackage || source.install.android?.applicationId !== app.androidPackage) return null;
      const google = googleClient(env, deps, secrets.googleServiceAccount);
      if (!google) return null;
      const releases = await google.trackReleases(app.androidPackage, "production");
      if (!releases.some(r => r.track === "production" && r.releaseLifecycleState === "RELEASE_LIFECYCLE_STATE_PUBLISHED"
          && r.activeArtifacts?.some(a => Number.isSafeInteger(a.versionCode) && a.versionCode! > 0))) return null;
      play = await playListing(deps, app.androidPackage, country);
      if (!play) return null;
    }
    for (const check of unchanged) if (!await check()) return null;
    if (JSON.stringify(await db.appTargets(app.id)) !== JSON.stringify(targets)) return null;
    result.appStore = { ios: listings.ios?.url ?? null, macos: listings.macos?.url ?? null, tvos: null };
    result.googlePlay.store = play;
    if (mixed || !device) return null;
    if (device.kind === "android") {
      const target = source.install.android;
      return install.android && target?.devices?.includes(device.family!) && atLeast(device.version, target.minOsVersion ?? "") ? play : null;
    }
    if (device.kind === "macos") {
      const target = install.macos?.testflight, listing = listings.macos;
      return target && listing && target.architectures.includes(device.architecture!)
        && atLeast(device.version, target.minOsVersion) && atLeast(device.version, listing.minimumOsVersion) ? listing.url : null;
    }
    const listing = listings.ios;
    return listing && install.ios?.devices?.includes(device.kind) && atLeast(device.version, listing.minimumOsVersion)
      && listing.supportedDevices?.some(d => d.startsWith(device.kind === "ipad" ? "iPad" : "iPhone")) ? listing.url : null;
  } catch {
    return null;
  }
}
