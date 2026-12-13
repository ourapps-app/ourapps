import type { AppManifest } from "@my/store-shared";
import { Db, type AppRow } from "./db.js";
import type { Deps, Env } from "./env.js";
import { appleClient, projectDelivery } from "./flow.js";
import { loadSecrets } from "./secrets.js";
import { loadManifest } from "./upstream.js";

type Device = { kind: "iphone" | "ipad" | "android" | "macos"; version: string; architecture?: "arm64" | "x64"; family?: "phone" | "tablet" };
type Listing = { url: string; minimumOsVersion: string; supportedDevices?: string[] };
const NONE = { ios: null, macos: null, tvos: null, iosOnMac: null };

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

// Same-version TestFlight and APK declarations accompany a finished store release; other versions do not.
export async function publishedStoreDestination(request: Request, env: Env, deps: Deps, app: AppRow): Promise<string | null> {
  const device = storeDevice(request);
  if (!device) return null;
  const country = String(request.cf?.country ?? request.headers.get("CF-IPCountry") ?? "").toLowerCase();
  if (!/^[a-z]{2}$/.test(country) || country === "xx") return null;
  try {
    const fetch = deps.fetch;
    const signal = AbortSignal.timeout(5_000);
    deps = { ...deps, fetch: (input, init) => fetch(input, { ...init, signal }) };
    const db = Db.from(env);
    const secrets = await loadSecrets(env, app.developerId, ["githubToken", "appleIssuerId", "appleKeyId", "applePrivateKey"], false);
    const source = await loadManifest(env, deps, app, secrets.githubToken);
    const targets = await db.appTargets(app.id);
    const manifest: AppManifest = projectDelivery(source, NONE, targets).manifest;
    const install = manifest.install;
    if (install.pwa || install.windows || install.tvos || install.macos?.packages.length) return null;
    if (!install.ios && !install.android && !install.macos) return null;
    // Google's published summary includes partial and halted rollouts; isolated full-rollout proof is required.
    if (install.android) return null;
    const listings: Partial<Record<"ios" | "macos", Listing>> = {};
    const unchanged: (() => Promise<boolean>)[] = [];
    for (const platform of ["ios", "macos"] as const) {
      if (!install[platform]) continue;
      const bundleId = platform === "ios" ? install.ios!.bundleId : install.macos!.testflight?.bundleId;
      const v = await db.appStoreVersion(app.id, platform);
      const configured = await db.platformApp(app, platform);
      if (!bundleId || !v?.appleVersionId || !v.appleAppId || v.stage !== "ready"
          || configured.bundleId !== bundleId || configured.ascAppId !== v.appleAppId
          || v.liveVersion !== manifest.version || v.draft.version !== manifest.version || Object.keys(v.errors).length) return null;
      const beta = (await db.testflightBuilds(app.id, 1, platform))[0];
      if (beta && (beta.version !== manifest.version || beta.buildNumber !== v.draft.buildNumber)) return null;
      const apple = appleClient(env, deps, secrets);
      const versions = await apple.appStoreVersions(v.appleAppId, platform);
      const current = versions.find(r => r.id === v.appleVersionId);
      if (versions.length >= 50 || !current || current.state !== "READY_FOR_DISTRIBUTION" || current.versionString !== manifest.version
          || versions.some(r => r.id !== current.id && r.state !== "REPLACED_WITH_NEW_VERSION")) return null;
      if (configured.betaGroupId) {
        const builds = await apple.groupBuilds(configured.betaGroupId);
        if (!builds || builds.some(b => typeof b.expired !== "boolean")) return null;
        const active = builds.filter(b => b.expired === false);
        const selected = active.find(b => b.id === v.synced.buildId);
        if (active.length && (!selected || !Number.isFinite(Date.parse(selected.uploadedDate))
            || active.some(b => b.id !== selected.id && (!Number.isFinite(Date.parse(b.uploadedDate)) || Date.parse(b.uploadedDate) >= Date.parse(selected.uploadedDate))))) return null;
      } else if (platform === "ios" && install.ios?.testflight) return null;
      const listing = await appleListing(deps, v.appleAppId, bundleId, manifest.version, country, platform === "macos");
      if (!listing) return null;
      listings[platform] = listing;
      unchanged.push(async () => JSON.stringify(await db.appStoreVersion(app.id, platform)) === JSON.stringify(v)
        && JSON.stringify((await db.testflightBuilds(app.id, 1, platform))[0]) === JSON.stringify(beta)
        && JSON.stringify(await db.platformApp(app, platform)) === JSON.stringify(configured));
    }
    for (const check of unchanged) if (!await check()) return null;
    if (JSON.stringify(await db.appTargets(app.id)) !== JSON.stringify(targets)) return null;
    if (device.kind === "android") return null;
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
