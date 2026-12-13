import { beforeEach, describe, expect, it } from "vitest";
import type { AppManifest } from "@my/store-shared";
import { Db, type AppStoreVersionRow } from "../src/db.js";
import type { Env } from "../src/env.js";
import { handle } from "../src/index.js";
import { saveSecrets } from "../src/secrets.js";
import { storeDevice } from "../src/store-redirect.js";
import { api, applePem, clearDb, createSkull, jsonRes, manifest, rsaPem, signIn, testDeps, testEnv, type TestDeps } from "./helpers.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36";

describe("published share links", () => {
  let env: Env, deps: TestDeps, appId: string, linkId: string, cookie: string;
  let source: AppManifest, state: string, listing: Record<string, unknown>, playState: string;
  let seen: { url: string; method: string }[], listingStatus: number, mutate: (() => Promise<void>) | null;
  let store: AppStoreVersionRow;
  let publishedVersion: string;
  let playHtml: string;
  let extraVersions: Record<string, unknown>[], groupBuilds: Record<string, unknown>[], groupNext: string | null;

  beforeEach(async () => {
    env = testEnv({ ASSETS: { fetch: async () => new Response("<html>install page</html>", { headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=3600" } }) } as unknown as Env["ASSETS"] });
    await clearDb(env);
    source = structuredClone(manifest) as AppManifest;
    source.install.android = null;
    source.install.ios!.devices = ["iphone", "ipad"];
    publishedVersion = source.version;
    playHtml = '<html><link rel="canonical" href="https://play.google.com/store/apps/details?id=com.example.skull&amp;hl=en_US"></html>';
    state = "READY_FOR_DISTRIBUTION";
    playState = "RELEASE_LIFECYCLE_STATE_PUBLISHED";
    listingStatus = 200;
    mutate = null;
    extraVersions = [];
    groupBuilds = [{ id: "build-7", type: "builds", attributes: { version: "7", uploadedDate: "2026-10-15T00:00:00Z", expired: false } }];
    groupNext = null;
    listing = { trackId: 123, bundleId: source.install.ios!.bundleId, version: source.version, kind: "software", minimumOsVersion: "17.0", supportedDevices: ["iPhone15", "iPadPro"] };
    seen = [];
    deps = testDeps(async (input, init) => {
      const request = new Request(input, init), url = new URL(request.url);
      seen.push({ url: url.href, method: request.method });
      if (url.pathname === "/repos/o/skull/releases/latest") return jsonRes({ assets: [{ name: "my-app.json", url: "https://api.github.com/manifest" }] });
      if (url.pathname === "/manifest") return jsonRes(source);
      if (url.host === "api.appstoreconnect.apple.com" && url.pathname === "/v1/apps/123/appStoreVersions") return jsonRes({ data: [{ id: "version-1", type: "appStoreVersions", attributes: { versionString: publishedVersion, appVersionState: state } }, ...extraVersions] });
      if (url.host === "api.appstoreconnect.apple.com" && url.pathname === "/v1/betaGroups/group-1/builds") return jsonRes({ data: groupBuilds, links: { next: groupNext } });
      if (url.host === "api.appstoreconnect.apple.com" && url.pathname === "/v1/appStoreVersions/version-1") return jsonRes({ data: { id: "version-1", type: "appStoreVersions", attributes: { versionString: source.version, appVersionState: state } } });
      if (url.host === "itunes.apple.com") {
        await mutate?.();
        return jsonRes({ results: [listing] }, listingStatus);
      }
      if (url.host === "oauth2.googleapis.com") return jsonRes({ access_token: "google-test", expires_in: 3600 });
      if (url.host === "androidpublisher.googleapis.com") return jsonRes({ releases: [{ track: "production", releaseLifecycleState: playState, activeArtifacts: [{ versionCode: 8 }] }] });
      if (url.host === "play.google.com") return new Response(playHtml, { status: listingStatus });
      return new Response("no stub", { status: 599 });
    });
    cookie = await signIn(env, deps);
    ({ appId, linkId } = await createSkull(env, deps, cookie));
    const db = Db.from(env), app = (await db.appById(appId))!;
    await env.DB.prepare("UPDATE apps SET bundle_id = ?, asc_app_id = ?, android_package = ?, beta_group_id = 'group-1', delivery_mode = 'stores' WHERE id = ?").bind(source.install.ios!.bundleId, "123", "com.example.skull", appId).run();
    await saveSecrets(env, app.developerId, {
      appleIssuerId: "issuer", appleKeyId: "key", applePrivateKey: await applePem(),
      googleServiceAccount: JSON.stringify({ type: "service_account", client_email: "test@example.com", private_key: await rsaPem(), project_id: "test" }),
    }, deps.now());
    store = {
      appId, platform: "ios", draft: { version: source.version, description: "", keywords: "", supportUrl: "", copyright: "", whatsNew: "", review: { firstName: "", lastName: "", email: "", phone: "", notes: "" }, buildNumber: "7" },
      synced: { buildId: "build-7" }, screenshots: null, errors: {}, appleAppId: "123", appleVersionId: "version-1", submissionId: null,
      stage: "ready", appleState: state, releaseType: "AFTER_APPROVAL", message: null, liveVersion: source.version,
      submittedAt: null, checkedAt: "2000-01-01T00:00:00Z", releasedAt: null, updatedAt: deps.now().toISOString(),
    };
    await db.putAppStoreVersion(store);
    seen.length = 0;
  });

  const request = (link: string, ua = IPHONE, extra: Record<string, string> = {}) => api(null, "GET", `/l/${link}`, undefined, { "User-Agent": ua, "CF-IPCountry": "GB", ...(/Android/.test(ua) ? { "Sec-CH-UA-Platform": '"Android"', "Sec-CH-UA-Platform-Version": '"15.0.0"' } : {}), ...extra });

  async function fallback(ua = IPHONE, extra: Record<string, string> = {}) {
    const response = await handle(request(linkId, ua, extra), env, deps);
    expect(response.status).toBe(200);
    expect(response.headers.has("Location")).toBe(false);
    expect(await response.text()).toContain("install page");
    return response;
  }

  async function playRelease() {
    source.install.android = { apk: "https://example.com/app.apk", applicationId: "com.example.skull", devices: ["phone"], minOsVersion: "12" };
    await Db.from(env).insertGooglePlayRelease({
      appId, track: "production", version: source.version, versionCode: 8, bundleUrl: "https://example.com/app.aab", status: "completed", userFraction: null,
      stage: "live", googleState: playState, message: null, committedAt: deps.now().toISOString(), checkedAt: deps.now().toISOString(), liveAt: deps.now().toISOString(), updatedAt: deps.now().toISOString(),
    });
  }

  it("keeps the same link from testing through verified public publication", async () => {
    await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "testing" }), env, deps);
    await fallback();
    const changed = await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "stores" }), env, deps);
    expect(changed.status).toBe(200);
    const response = await handle(request(linkId), env, deps);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://apps.apple.com/gb/app/id123");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Vary")).toContain("User-Agent");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(seen.filter(r => new URL(r.url).hostname === "api.appstoreconnect.apple.com").every(r => r.method === "GET")).toBe(true);
    expect(await Db.from(env).linkById(linkId)).not.toBeNull();
  });

  it("checks current publication even when saved readiness is old", async () => {
    const response = await handle(request(linkId), env, deps);
    expect(response.status).toBe(302);
    state = "PENDING_DEVELOPER_RELEASE";
    await fallback();
    state = "READY_FOR_DISTRIBUTION";
    listingStatus = 404;
    await fallback();
  });

  it("does not confuse approval or replaced versions with publication, but verifies fresh evidence over stale records", async () => {
    for (state of ["PENDING_DEVELOPER_RELEASE", "REPLACED_WITH_NEW_VERSION", "REJECTED"]) await fallback();
    state = "READY_FOR_DISTRIBUTION";
    store.errors.follow = "Could not check with Apple";
    await Db.from(env).putAppStoreVersion(store);
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
  });

  it("requires declared and store-confirmed iPad support", async () => {
    source.install.ios!.devices = ["iphone"];
    await fallback(IPAD);
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    source.install.ios!.devices = ["ipad"];
    await fallback(IPHONE);
    listing.supportedDevices = ["iPhone15"];
    await fallback(IPAD);
    listing.supportedDevices = ["iPadPro"];
    expect((await handle(request(linkId, IPAD), env, deps)).status).toBe(302);
    delete source.install.ios!.devices;
    await fallback(IPAD);
  });

  it("keeps ambiguous desktops, iPads presenting as Macs, tablets, televisions and crawlers on the page", async () => {
    for (const ua of [MAC, ANDROID.replace(" Mobile", ""), ANDROID + " Android TV", IPHONE + " Googlebot", "Windows NT 10.0", "", IPHONE.replace("iPhone;", "iPod;")]) await fallback(ua);
    await fallback(IPHONE, { "Sec-Purpose": "prefetch" });
    await fallback(IPHONE, { "CF-IPCountry": "" });
    listing.minimumOsVersion = "19.0";
    await fallback(IPHONE);
  });

  it("keeps mixed web, desktop and television variants on the page", async () => {
    source.install.pwa = "https://example.com";
    await fallback();
    source.install.pwa = null;
    source.install.windows = { packages: [{ url: "https://example.com/app.exe", format: "exe", architectures: ["x64"], minOsVersion: "10", signing: "unsigned" }] };
    await fallback();
    source.install.windows = null;
    source.install.tvos = { bundleId: "com.example.skull.tv", minOsVersion: "18" };
    await fallback();
  });

  it("requires the owner to end testing even if a public version exists", async () => {
    await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "testing" }), env, deps);
    await fallback();
    await Db.from(env).insertTestflightBuild({ appId, version: source.version, buildNumber: "8", uploadId: null, uploadFileId: null, buildId: "different", whatsNew: null, state: "approved", message: null, createdAt: deps.now().toISOString(), updatedAt: deps.now().toISOString() });
    await fallback();
    await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "stores" }), env, deps);
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
  });

  it("keeps disabled and changed targets off redirects", async () => {
    await Db.from(env).setAppTarget(appId, "ios", false);
    await fallback();
    await Db.from(env).setAppTarget(appId, "ios", true);
    mutate = async () => { await Db.from(env).setAppTarget(appId, "ios", false); };
    await fallback();
  });

  it("preserves revocation and expiry, including revocation during remote checks", async () => {
    mutate = async () => { await env.DB.prepare("UPDATE links SET revoked_at = ? WHERE id = ?").bind(deps.now().toISOString(), linkId).run(); };
    expect((await handle(request(linkId), env, deps)).status).toBe(410);
    await env.DB.prepare("UPDATE links SET revoked_at = NULL, expires_at = '2000-01-01' WHERE id = ?").bind(linkId).run();
    seen.length = 0;
    expect((await handle(request(linkId), env, deps)).status).toBe(410);
    expect(seen).toEqual([]);
    expect((await handle(request("unknown"), env, deps)).status).toBe(404);
  });

  it("does not redirect when listing identity or version differs", async () => {
    for (const change of [{ bundleId: "other.bundle" }, { version: "0.0.9" }, { trackId: 999 }]) {
      const before = { ...listing };
      Object.assign(listing, change);
      await fallback();
      listing = before;
    }
  });

  it("uses the appropriate verified store on the unchanged link and keeps unsupported devices on the page", async () => {
    await fallback(ANDROID);
    await playRelease();
    expect((await handle(request(linkId), env, deps)).headers.get("Location")).toBe("https://apps.apple.com/gb/app/id123");
    expect((await handle(request(linkId, ANDROID), env, deps)).headers.get("Location")).toBe("https://play.google.com/store/apps/details?id=com.example.skull");
    source.install.ios = null;
    await fallback(IPHONE);
    expect((await handle(request(linkId, ANDROID), env, deps)).status).toBe(302);
    expect(seen.filter(r => new URL(r.url).hostname === "androidpublisher.googleapis.com").every(r => r.method === "GET")).toBe(true);
  });

  it("requires owner mode, current production publication and a public Google listing, not a stored rollout plan", async () => {
    source.install.ios = null;
    await playRelease();
    playState = "RELEASE_LIFECYCLE_STATE_APPROVED_NOT_PUBLISHED";
    await fallback(ANDROID);
    playState = "RELEASE_LIFECYCLE_STATE_PUBLISHED";
    await env.DB.prepare("UPDATE google_play_releases SET status = 'inProgress', user_fraction = 0.1").run();
    expect((await handle(request(linkId, ANDROID), env, deps)).status).toBe(302);
    await env.DB.prepare("UPDATE google_play_releases SET status = 'completed', user_fraction = NULL").run();
    listingStatus = 404;
    await fallback(ANDROID);
  });

  it("rejects a package mismatch and lets the owner select the existing public listing rather than a testing build", async () => {
    await playRelease();
    source.install.android!.applicationId = "other.package";
    await fallback(ANDROID);
    source.install.android!.applicationId = "com.example.skull";
    const previous = (await Db.from(env).googlePlayReleases(appId))[0];
    await Db.from(env).insertGooglePlayRelease({ ...previous, track: "alpha", version: "0.2.0" });
    expect((await handle(request(linkId, ANDROID), env, deps)).status).toBe(302);
  });

  it("never redirects API update responses or previews", async () => {
    const response = await handle(api(null, "GET", `/api/public/links/${linkId}/latest`, undefined, { "User-Agent": IPHONE }), env, deps);
    expect(response.status).toBe(200);
    expect(response.headers.has("Location")).toBe(false);
    const latest = await response.json() as { version: string };
    expect(latest.version).toBe(source.version);
    expect(seen.every(r => new URL(r.url).hostname !== "itunes.apple.com")).toBe(true);
  });

  it("does not rewrite credentials or change stored readiness while checking publication", async () => {
    const db = Db.from(env), owner = (await db.appById(appId))!.developerId;
    const before = await db.secretsBlob(owner);
    env = { ...env, MASTER_KEY_PREVIOUS: env.MASTER_KEY, MASTER_KEY: "rotated-test-key" };
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    expect(await db.secretsBlob(owner)).toBe(before);
    const page = await handle(api(null, "GET", `/api/public/links/${linkId}`, undefined, { "User-Agent": IPHONE, "CF-IPCountry": "GB" }), env, deps);
    expect(page.status).toBe(200);
    expect((await page.json() as { storeRedirect: string }).storeRedirect).toBe("https://apps.apple.com/gb/app/id123");
    expect(await db.secretsBlob(owner)).toBe(before);
    expect(await db.appStoreVersion(appId, "ios")).toEqual(store);
    expect(seen.every(r => r.method === "GET")).toBe(true);
  });

  it("uses a separate verified Mac listing only with declared hardware and system support", async () => {
    const bundleId = source.install.ios!.bundleId;
    source.install.ios = null;
    source.install.macos = { packages: [], testflight: { bundleId, minOsVersion: "13.0", architectures: ["arm64"] } };
    const db = Db.from(env), app = (await db.appById(appId))!;
    await db.setAppTestflight({ ...app, platform: "macos" });
    await db.putAppStoreVersion({ ...store, platform: "macos" });
    listing.kind = "mac-software";
    listing.minimumOsVersion = "13.0";
    const hints = { "Sec-CH-UA-Platform": '"macOS"', "Sec-CH-UA-Arch": '"arm"', "Sec-CH-UA-Platform-Version": '"14.0.0"' };
    await fallback(MAC);
    expect((await handle(request(linkId, MAC, hints), env, deps)).status).toBe(302);
    await fallback(MAC, { ...hints, "Sec-CH-UA-Arch": '"x86"' });
    await fallback(MAC, { ...hints, "Sec-CH-UA-Platform-Version": '"12.0.0"' });
    await fallback(IPHONE);
    source.install.macos.packages = [{ url: "https://example.com/app.dmg", format: "dmg", architectures: ["arm64"], minOsVersion: "13.0", signing: "signed", notarization: "notarized" }];
    await fallback(MAC, hints);
  });

  it("keeps conflicting device hints and unreadable manifests on the page", async () => {
    await fallback(IPHONE, { "Sec-CH-UA-Platform": '"Android"' });
    source.schema = 2 as 1;
    await fallback();
  });

  it("keeps privacy headers on alternate slash forms and serves inactive links as HTML", async () => {
    const response = await handle(api(null, "GET", `/l//${linkId}`, undefined, { "User-Agent": IPHONE, "CF-IPCountry": "GB" }), env, deps);
    expect(response.status).toBe(302);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    const wait = await handle(api(null, "GET", `/l/${linkId}/wait/build`, undefined, { "User-Agent": IPHONE, "CF-IPCountry": "GB" }), env, deps);
    expect(wait.status).toBe(302);
    expect(wait.headers.get("Cache-Control")).toBe("private, no-store");
    const missing = await handle(request("missing"), env, deps);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("Content-Type")).toBe("text/html");
    expect(await missing.text()).toContain("install page");
  });

  it("rechecks the owner's delivery choice after provider verification", async () => {
    mutate = async () => {
      await env.DB.prepare("UPDATE apps SET delivery_mode = 'testing' WHERE id = ?").bind(appId).run();
    };
    await fallback();
    expect(seen.some(r => new URL(r.url).hostname === "itunes.apple.com")).toBe(true);
  });

  it("reads the root HTML shell for testing, missing, revoked and late-revoked slash paths", async () => {
    const paths: string[] = [];
    env.ASSETS = { fetch: async (request: Request) => {
      const path = new URL(request.url).pathname;
      paths.push(path);
      if (path !== "/") return new Response(null, { status: 301, headers: { Location: path.replace(/\/{2,}/g, "/") } });
      return new Response("<html>install page</html>", { headers: { "Content-Type": "text/html" } });
    } } as unknown as Env["ASSETS"];
    const db = Db.from(env);
    const check = async (id: string, status: number) => {
      const response = await handle(api(null, "GET", `/l//${id}/wait/build/`, undefined, { "User-Agent": IPHONE, "CF-IPCountry": "GB" }), env, deps);
      expect(response.status).toBe(status);
      expect(response.headers.has("Location")).toBe(false);
      expect(response.headers.get("Content-Type")).toBe("text/html");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.text()).toContain("install page");
    };
    await db.setDeliveryMode(appId, "testing");
    await check(linkId, 200);
    await check("missing", 404);
    await db.revokeLink(linkId, deps.now().toISOString());
    await check(linkId, 410);
    await env.DB.prepare("UPDATE links SET revoked_at = NULL WHERE id = ?").bind(linkId).run();
    await db.setDeliveryMode(appId, "stores");
    mutate = () => db.revokeLink(linkId, deps.now().toISOString());
    await check(linkId, 410);
    expect(paths).toEqual(["/", "/", "/", "/"]);
  });

  it("uses a live listing after the owner ends testing, even with other development work", async () => {
    extraVersions = [{ id: "outside", type: "appStoreVersions", attributes: { versionString: "next", appVersionState: "PREPARE_FOR_SUBMISSION" } }];
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    extraVersions = [];
    groupBuilds.push({ id: "outside", type: "builds", attributes: { version: "8", uploadedDate: "2026-10-16T00:00:00Z", expired: false } });
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
  });

  it("does not inspect or change tester groups after the owner selects store delivery", async () => {
    groupBuilds.push({ id: "unknown", type: "builds", attributes: { version: "8", uploadedDate: "2026-10-16T00:00:00Z" } });
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    groupBuilds.pop();
    groupNext = "https://api.appstoreconnect.apple.com/more";
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    expect(seen.every(r => !r.url.includes("betaGroups"))).toBe(true);
  });

  it("provides the same verified destination for client navigation and a later hinted request", async () => {
    const response = await handle(api(null, "GET", `/api/public/links/${linkId}`, undefined, { "User-Agent": IPHONE, "CF-IPCountry": "GB" }), env, deps);
    expect(response.status).toBe(200);
    expect((await response.json() as { storeRedirect: string }).storeRedirect).toBe("https://apps.apple.com/gb/app/id123");
    const preview = await handle(api(cookie, "GET", `/api/dev/apps/${appId}/preview`), env, deps);
    expect(preview.headers.has("Location")).toBe(false);
    expect(await preview.json()).not.toHaveProperty("storeRedirect");
  });

  it("defaults to testing and validates deliberate owner changes", async () => {
    const another = await createSkull(env, deps, cookie);
    expect((await Db.from(env).appById(another.appId))?.deliveryMode).toBe("testing");
    for (const deliveryMode of ["public", null, true]) {
      expect((await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode }), env, deps)).status).toBe(400);
    }
    const other = await signIn(env, deps, { id: 99, login: "other", name: "Other" });
    expect((await handle(api(other, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "stores" }), env, deps)).status).toBe(404);
  });

  it("routes to a published listing rather than claiming the latest repository build is public", async () => {
    source.version = "0.2.0";
    expect(publishedVersion).toBe("0.1.0");
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
    await playRelease();
    expect((await handle(request(linkId, ANDROID), env, deps)).status).toBe(302);
  });

  it("does not restore store delivery through a stale unrelated application save", async () => {
    const db = Db.from(env);
    const stale = (await db.appById(appId))!;
    expect(stale.deliveryMode).toBe("stores");
    await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "testing" }), env, deps);
    stale.tagline = "Saved concurrently";
    await db.updateApp(stale);
    expect((await db.appById(appId))?.deliveryMode).toBe("testing");
    expect((await db.appById(appId))?.tagline).toBe(stale.tagline);
    const metadata = await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { tagline: "Owner details" }), env, deps);
    expect(await metadata.json()).toHaveProperty("app.deliveryMode", "testing");
    await handle(api(cookie, "POST", `/api/dev/apps/${appId}/build-token`), env, deps);
    expect((await db.appById(appId))?.deliveryMode).toBe("testing");
    await fallback();
    await handle(api(cookie, "PUT", `/api/dev/apps/${appId}`, { deliveryMode: "stores" }), env, deps);
    expect((await handle(request(linkId), env, deps)).status).toBe(302);
  });

  it("requires Android device and system declarations with reliable browser hints", async () => {
    source.install.ios = null;
    await playRelease();
    delete source.install.android!.devices;
    await fallback(ANDROID);
    source.install.android!.devices = ["phone"];
    delete source.install.android!.minOsVersion;
    await fallback(ANDROID);
    source.install.android!.minOsVersion = "12";
    await fallback(ANDROID.replace(" Mobile", ""));
    source.install.android!.devices = ["tablet"];
    expect((await handle(request(linkId, ANDROID.replace(" Mobile", "")), env, deps)).status).toBe(302);
    await fallback(ANDROID, { "Sec-CH-UA-Platform-Version": "" });
    await fallback(ANDROID, { "Sec-CH-UA-Platform-Version": '"9.0.0"' });
  });

  it("reads a bounded public Google listing without accepting missing or mismatched identities", async () => {
    source.install.ios = null;
    await playRelease();
    const canonical = playHtml;
    playHtml = `${" ".repeat(800_000)}${canonical}`;
    expect((await handle(request(linkId, ANDROID), env, deps)).status).toBe(302);
    for (const body of ["<html>Unavailable</html>", canonical.replace("com.example.skull", "other.package"), canonical.replace("play.google.com", "example.com"), `${" ".repeat(2_100_000)}${canonical}`]) {
      playHtml = body;
      await fallback(ANDROID);
    }
  });

  it("ends testing offers on share pages while preserving the update response", async () => {
    await playRelease();
    const page = await handle(api(null, "GET", `/api/public/links/${linkId}`, undefined, { "CF-IPCountry": "GB" }), env, deps);
    const data = await page.json() as { app: { deliveryMode: string }; release: { install: { ios: { testflight: string | null } }; googlePlay: { testing: string | null }; apple: { ios: unknown } } };
    expect(data.app.deliveryMode).toBe("stores");
    expect(data.release.install.ios.testflight).toBeNull();
    expect(data.release.apple.ios).toBeNull();
    expect(data.release.googlePlay.testing).toBeNull();
    const latest = await handle(api(null, "GET", `/api/public/links/${linkId}/latest`), env, deps);
    expect(latest.status).toBe(200);
    expect(await latest.json()).toHaveProperty("android.version", source.version);
  });
});

it("requires explicit Mac platform, architecture and version hints rather than treating an iPad as a Mac", () => {
  expect(storeDevice(new Request("https://ourapps.app", { headers: { "User-Agent": MAC } }))).toBeNull();
  expect(storeDevice(new Request("https://ourapps.app", { headers: { "User-Agent": MAC, "Sec-CH-UA-Platform": '"macOS"', "Sec-CH-UA-Arch": '"arm"', "Sec-CH-UA-Platform-Version": '"14.0.0"' } }))).toEqual({ kind: "macos", version: "14.0.0", architecture: "arm64" });
});
