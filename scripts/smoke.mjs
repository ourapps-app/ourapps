// Live check of ourapps against a running deployment, the way an agent uses it.
// Usage: OURAPPS_API_KEY=oa_... node scripts/smoke.mjs [--base https://ourapps.app]
// Optional OURAPPS_READ_API_KEY checks that an owner's read-only key cannot save target selection.
// Without a key only the public part runs. With a manage key it walks every endpoint agents.md
// lists on a throwaway app, compares answers with the documented shapes, and deletes what it made.
// It never calls endpoints that change anything at Apple or GitHub; App Store and Apple Pay calls stop at "set up TestFlight first".
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const baseAt = args.indexOf("--base");
const base = (baseAt >= 0 ? args[baseAt + 1] : "https://ourapps.app").replace(/\/$/, "");
const local = /^http:\/\/localhost(:\d+)?$/.test(base);
const key = process.env.OURAPPS_API_KEY ?? "";
const agentsMd = readFileSync(new URL("../site/public/agents.md", import.meta.url), "utf8");

const results = [];
const exercised = new Set();
let failures = 0;

function record(ok, name, detail = "") {
  results.push({ ok, name, detail });
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
}

// Records the call against the documented route pattern, then returns status, headers and parsed body.
async function call(method, path, { body, rawBody, auth = key, token, pattern } = {}) {
  exercised.add(`${method} ${pattern ?? path}`);
  const headers = { Accept: "application/json" };
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(base + path, { method, headers, body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: "manual" });
  const text = method === "HEAD" ? "" : await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

const has = (obj, keys) => keys.filter((k) => !(obj && k in obj));
function expectKeys(name, obj, keys) {
  const missing = has(obj, keys);
  record(missing.length === 0, name, missing.length ? `missing ${missing.join(", ")}` : "");
}
function expectStatus(name, res, status) {
  const ok = Array.isArray(status) ? status.includes(res.status) : res.status === status;
  record(ok, name, ok ? "" : `status ${res.status}, body ${res.text.slice(0, 160)}`);
}

// Documented endpoints: lines in agents.md code blocks that start with a method and an /api path.
function documentedEndpoints() {
  const out = new Set();
  for (const m of agentsMd.matchAll(/^(GET|POST|PUT|DELETE|HEAD)(?:,\s*(?:GET|POST|PUT|DELETE|HEAD))*\s+(\/api\/[^\s`]+)/gm)) out.add(`${m[1]} ${m[2]}`);
  for (const m of agentsMd.matchAll(/`(GET|POST|PUT|DELETE|HEAD)(?:\|(?:GET|HEAD))?\s+(\/api\/[^\s`]+)`/g)) out.add(`${m[1]} ${m[2]}`);
  return [...out].map((e) => e.replace(/\?.*$/, ""));
}

// The App object as agents.md lists it.
function documentedAppFields() {
  const m = agentsMd.match(/App object: `\{ ([^}]+) \}`/);
  return m ? m[1].split(",").map((f) => f.trim()) : [];
}

const targetKeys = ["ios", "android", "web", "macos", "windows", "tvos"];
const defaultTargets = Object.fromEntries(targetKeys.map((target) => [target, true]));

function expectTargets(name, res, expected) {
  expectStatus(name, res, 200);
  const targets = res.json?.targets;
  record(Object.keys(res.json ?? {}).length === 1 && targets !== null && typeof targets === "object"
    && Object.keys(targets).length === targetKeys.length
    && targetKeys.every((target) => typeof targets[target] === "boolean" && targets[target] === expected[target]), `${name} has exactly six expected booleans`);
  record(res.headers.get("cache-control") === "no-store", `${name} is not cached`);
}

async function targetChecks(id, buildToken, app, detail, listed) {
  const readPath = `/api/build/${id}/targets`;
  const read = (options = {}) => call("GET", readPath, { token: buildToken, pattern: "/api/build/:app/targets", ...options });
  const write = (target, options) => call("PUT", `/api/dev/apps/${id}/targets/${target}`, { pattern: "/api/dev/apps/:id/targets/:target", ...options });
  for (const [name, value] of [["created app", app], ["app detail", detail], ["app list", listed]]) {
    record(Object.keys(value?.targets ?? {}).length === 6 && targetKeys.every((target) => value?.targets?.[target] === true), `${name} defaults to six enabled targets`);
  }
  expectTargets("build-token target defaults", await read(), defaultTargets);
  for (const [name, options] of [["missing token", { auth: "", token: "" }], ["invalid token", { token: "0".repeat(48) }], ["developer key", { token: "" }]]) {
    expectStatus(`target read refuses ${name}`, await read(options), 401);
  }
  expectStatus("a build token cannot save targets", await write("tvos", { token: buildToken, body: { enabled: false } }), 401);
  const readKey = process.env.OURAPPS_READ_API_KEY;
  if (readKey) {
    const identity = await call("GET", "/api/dev/me", { auth: readKey });
    record(identity.status === 200 && identity.json?.scope === "read" && identity.json?.developer?.id === app.developerId, "optional read key belongs to the owner with read scope");
    expectStatus("a read-only key cannot save targets", await write("tvos", { auth: readKey, body: { enabled: false } }), 403);
  } else {
    console.log("pending read-only target write check: set OURAPPS_READ_API_KEY to an owner read key");
  }
  const sibling = await call("POST", "/api/dev/apps", { body: { name: "Poker Night scope check", repo: "george-mcintyre/ourapps-smoke-test", showOnPage: false } });
  expectStatus("create a second throwaway app for target token scope", sibling, 201);
  if (sibling.json?.app?.id) {
    const siblingId = sibling.json.app.id;
    try {
      record(typeof sibling.json.buildToken === "string" && sibling.json.buildToken.length > 0, "the scope-check app returns a build token");
      expectStatus("target reads refuse another app's token", await read({ token: sibling.json.buildToken }), 401);
      expectStatus("the target token cannot read another app", await call("GET", `/api/build/${siblingId}/targets`, { token: buildToken, pattern: "/api/build/:app/targets" }), 401);
    } finally {
      expectStatus("delete the scope-check app", await call("DELETE", `/api/dev/apps/${siblingId}`, { pattern: "/api/dev/apps/:id" }), 200);
    }
  }
  for (const target of targetKeys) {
    try {
      const disabled = { ...defaultTargets, [target]: false };
      expectTargets(`disable ${target}`, await write(target, { body: { enabled: false } }), disabled);
      expectTargets(`repeat disable ${target}`, await write(target, { body: { enabled: false } }), disabled);
      expectTargets(`read disabled ${target}`, await read(), disabled);
    } finally {
      expectTargets(`restore ${target}`, await write(target, { body: { enabled: true } }), defaultTargets);
    }
    expectTargets(`read restored ${target}`, await read(), defaultTargets);
  }
  const invalid = [undefined, null, [], true, {}, { enabled: "false" }, { enabled: 0 }, { enabled: null }, { enabled: false, extra: true }];
  for (const body of invalid) {
    expectStatus("target save refuses an invalid body", await write("tvos", { body }), 400);
    expectTargets("invalid save preserves targets", await read(), defaultTargets);
  }
  expectStatus("target save refuses malformed JSON", await write("tvos", { rawBody: "{" }), 400);
  expectStatus("target save refuses an unknown target", await write("unknown", { body: { enabled: false } }), 400);
  expectTargets("rejected saves preserve targets", await read(), defaultTargets);
}

async function publicChecks() {
  const health = await call("GET", "/api/health", { auth: "" });
  // Local runs have no GitHub sign-in configured.
  record(health.status === 200 && health.json?.ok === true && (local || health.json?.oauth) && health.json?.links && health.json?.secrets, "health reports every secret configured", JSON.stringify(health.json));
  for (const path of ["/agents.md", "/contract.md", "/llms.txt", "/web/install-banner.js", "/reference", "/terms"]) {
    const res = await fetch(base + path);
    record(res.status === 200, `GET ${path}`, res.status === 200 ? "" : String(res.status));
  }
  const policy = await fetch(base + "/privacy/00000000000000000000");
  record(policy.status === 404 && (policy.headers.get("x-robots-tag") ?? "").includes("noindex"), "an unknown privacy policy address is a 404 and not indexed", String(policy.status));
  const session = await call("GET", "/api/auth/session", { auth: "" });
  record(session.status === 200 && session.json === null, "GET /api/auth/session answers null for a visitor", `${session.status} ${session.text.slice(0, 80)}`);
  const unknown = await call("GET", "/api/public/links/000000000000000000000000", { auth: "", pattern: "/api/public/links/:id" });
  expectStatus("an unknown share link is a 404", unknown, 404);
  for (const path of ["/l/000000000000000000000000", "/l//000000000000000000000000/wait/build/"]) {
    for (const method of ["GET", "HEAD"]) {
      const page = await call(method, path, { auth: "" });
      expectStatus(`${method} ${path} is a 404`, page, 404);
      record(!page.headers.has("location") && (page.headers.get("content-type") ?? "").includes("text/html")
        && page.headers.get("cache-control") === "private, no-store" && page.headers.get("referrer-policy") === "no-referrer"
        && page.headers.get("x-robots-tag") === "noindex, nofollow"
        && (method === "HEAD" || page.text.includes("<html")), `${method} ${path} serves the private HTML shell`);
    }
  }
  const noKey = await call("GET", "/api/dev/apps", { auth: "" });
  expectStatus("the dev API needs a key", noKey, 401);
  const badKey = await call("GET", "/api/dev/me", { auth: "oa_" + "0".repeat(40) });
  expectStatus("an unknown key is refused", badKey, 401);
}

async function keyedChecks() {
  const me = await call("GET", "/api/dev/me");
  expectStatus("GET /api/dev/me", me, 200);
  expectKeys("me shape", me.json, ["developer", "authVia", "scope", "termsVersion", "secrets"]);
  record(me.json?.authVia === "key", "me says the key is in use", me.json?.authVia);
  if (me.json?.scope !== "manage") {
    record(false, "the key has manage scope", `scope is ${me.json?.scope}; the walk needs a manage key`);
    return;
  }
  expectKeys("me.secrets shape", me.json.secrets, ["apple", "appleSavedAt", "appleTeamId", "appleTeamIdSavedAt", "github", "githubSavedAt", "signing"]);
  const { slug, displayName } = me.json.developer;
  const same = await call("PUT", "/api/dev/me", { body: { slug, displayName } });
  expectStatus("PUT /api/dev/me with the current values", same, 200);
  record(same.json?.developer?.slug === slug && same.json?.developer?.displayName === displayName, "the profile is unchanged");
  const devPage = await call("GET", `/api/public/dev/${encodeURIComponent(slug)}`, { auth: "", pattern: "/api/public/dev/:slug" });
  expectStatus("GET /api/public/dev/:slug", devPage, 200);
  expectKeys("developer page shape", devPage.json, ["developer", "apps"]);

  const list = await call("GET", "/api/dev/apps");
  expectStatus("GET /api/dev/apps", list, 200);
  record(Array.isArray(list.json?.apps), "apps is a list");

  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const created = await call("POST", "/api/dev/apps", {
    body: { name: `Smoke test ${stamp}`, repo: "george-mcintyre/ourapps-smoke-test", tagline: "Created by scripts/smoke.mjs", screenshots: [], screenshotsByPlatform: { iphone: [], ipad: [], android: [], web: [] }, showOnPage: false },
  });
  expectStatus("POST /api/dev/apps", created, 201);
  const app = created.json?.app;
  const buildToken = created.json?.buildToken;
  record(typeof buildToken === "string" && buildToken.length === 48, "the build token is 48 hex characters", String(buildToken?.length));
  if (!app?.id) return;
  const id = app.id;
  const P = (s) => s.replace(":id", id);
  try {
    const fields = documentedAppFields();
    const actual = Object.keys(app);
    const missing = fields.filter((f) => !actual.includes(f));
    const extra = actual.filter((f) => !fields.includes(f));
    record(missing.length === 0 && extra.length === 0, "the App object matches agents.md", [missing.length ? `missing ${missing.join(", ")}` : "", extra.length ? `undocumented ${extra.join(", ")}` : ""].filter(Boolean).join("; "));
    record(app.deliveryMode === "testing", "new apps default to testing delivery", app.deliveryMode);

    const got = await call("GET", P("/api/dev/apps/:id"), { pattern: "/api/dev/apps/:id" });
    expectStatus("GET /api/dev/apps/:id", got, 200);
    expectKeys("app detail shape", got.json, ["app", "links"]);
    const targetList = await call("GET", "/api/dev/apps");
    expectStatus("list the throwaway app's targets", targetList, 200);
    await targetChecks(id, buildToken, app, got.json?.app, targetList.json?.apps?.find((item) => item.id === id));
    const distribution = await call("GET", `/api/build/${id}/tvos/testflight/distribution`, { auth: buildToken, pattern: "/api/build/:app/:platform/testflight/distribution" });
    expectStatus("distribution status requires configured platform setup", distribution, 409);

    const bad = await call("PUT", P("/api/dev/apps/:id"), { body: { bundleId: "not a bundle id" }, pattern: "/api/dev/apps/:id" });
    expectStatus("a malformed bundle ID is refused", bad, 400);
    const updated = await call("PUT", P("/api/dev/apps/:id"), { body: { tagline: "Updated by the smoke check", screenshotsByPlatform: { web: ["https://example.com/shot.png"] }, deliveryMode: "stores" }, pattern: "/api/dev/apps/:id" });
    expectStatus("PUT /api/dev/apps/:id", updated, 200);
    record(updated.json?.app?.tagline === "Updated by the smoke check" && updated.json?.app?.screenshotsByPlatform?.web?.length === 1, "the update is returned");
    record(updated.json?.app?.deliveryMode === "stores", "the owner selects finished store delivery", updated.json?.app?.deliveryMode);

    const release = await call("GET", P("/api/dev/apps/:id/release"), { pattern: "/api/dev/apps/:id/release" });
    expectStatus("GET /api/dev/apps/:id/release", release, 200);
    expectKeys("release status shape", release.json, ["ok", "githubToken", "appleKey", "tag", "publishedAt", "assets", "manifestUrl", "version", "install", "web", "screenshots", "changelog", "errors"]);
    record(release.json?.ok === false && release.json?.errors?.length > 0, "a missing repository is reported in plain words", release.json?.errors?.[0]);

    const preview = await call("GET", P("/api/dev/apps/:id/preview"), { pattern: "/api/dev/apps/:id/preview" });
    expectStatus("GET /api/dev/apps/:id/preview", preview, 200);
    expectKeys("preview shape", preview.json, ["developer", "app", "release", "releaseError", "history", "screenshots", "preview"]);

    const link = await call("POST", P("/api/dev/apps/:id/links"), { body: { label: "smoke check" }, pattern: "/api/dev/apps/:id/links" });
    expectStatus("POST /api/dev/apps/:id/links", link, 201);
    expectKeys("link shape", link.json, ["link", "url"]);
    const linkId = link.json?.link?.id;
    if (linkId) {
      const L = (s) => s.replace(":id", linkId);
      const page = await call("GET", L("/api/public/links/:id"), { auth: "", pattern: "/api/public/links/:id" });
      expectStatus("GET /api/public/links/:id", page, 200);
      expectKeys("public link page shape", page.json, ["linkId", "developer", "app", "release", "releaseError", "history", "screenshots", "storeRedirect"]);
      record(page.json?.storeRedirect === null, "an unpublished app keeps the install page", page.json?.storeRedirect);
      record(!page.text.includes("ourapps-smoke-test"), "the public link data does not name the repository", page.json?.releaseError);
      const qr = await fetch(base + L("/api/public/links/:id/qr.svg"));
      exercised.add("GET /api/public/links/:id/qr.svg");
      record(qr.status === 200 && (qr.headers.get("content-type") ?? "").includes("svg"), "GET /api/public/links/:id/qr.svg", String(qr.status));
      const latest = await call("GET", L("/api/public/links/:id/latest"), { auth: "", pattern: "/api/public/links/:id/latest" });
      record(latest.status === 503 && /no release/.test(latest.json?.error ?? ""), "GET /api/public/links/:id/latest says no release without naming the repository", `status ${latest.status} ${latest.text.slice(0, 120)}`);
      record(!latest.text.includes("ourapps-smoke-test"), "the update check does not leak the repository name");

      const renamed = await call("PUT", L("/api/dev/links/:id"), { body: { label: "smoke check renamed" }, pattern: "/api/dev/links/:id" });
      expectStatus("PUT /api/dev/links/:id", renamed, 200);
      record(renamed.json?.link?.label === "smoke check renamed" && renamed.json?.link?.id === linkId, "renaming keeps the address");
      const revoked = await call("POST", L("/api/dev/links/:id/revoke"), { pattern: "/api/dev/links/:id/revoke" });
      expectStatus("POST /api/dev/links/:id/revoke", revoked, 200);
      const gone = await call("GET", L("/api/public/links/:id"), { auth: "", pattern: "/api/public/links/:id" });
      expectStatus("a revoked link stops answering", gone, 410);
      const removed = await call("DELETE", L("/api/dev/links/:id"), { pattern: "/api/dev/links/:id" });
      expectStatus("DELETE /api/dev/links/:id", removed, 200);
    }

    const rotated = await call("POST", P("/api/dev/apps/:id/build-token"), { pattern: "/api/dev/apps/:id/build-token" });
    expectStatus("POST /api/dev/apps/:id/build-token", rotated, 200);
    const newToken = rotated.json?.buildToken;
    record(typeof newToken === "string" && /^[a-f0-9]{48}$/.test(newToken), "rotation returns a build token");
    const targetPath = `/api/build/${id}/targets`;
    const targetPattern = "/api/build/:app/targets";
    expectStatus("target reads refuse the rotated token", await call("GET", targetPath, { token: buildToken, pattern: targetPattern }), 401);
    expectTargets("target reads accept the replacement token", await call("GET", targetPath, { token: newToken, pattern: targetPattern }), defaultTargets);
    const oldRefused = await call("GET", P("/api/build/:id/signing"), { token: buildToken, pattern: "/api/build/:id/signing" });
    expectStatus("the old build token stops working", oldRefused, 401);
    const signingHead = await call("HEAD", P("/api/build/:id/signing"), { token: newToken, pattern: "/api/build/:id/signing" });
    expectStatus("HEAD /api/build/:id/signing before TestFlight is set up is a 404", signingHead, 404);
    const signing = await call("GET", P("/api/build/:id/signing"), { token: newToken, pattern: "/api/build/:id/signing" });
    record(signing.status === 404 && typeof signing.json?.error === "string", "GET /api/build/:id/signing explains why it is not ready", signing.json?.error);
    const upload = await call("POST", P("/api/build/:id/testflight/upload"), { token: newToken, body: { version: "0", buildNumber: "0", fileName: "x.ipa", fileSize: 1 }, pattern: "/api/build/:id/testflight/upload" });
    expectStatus("POST /api/build/:id/testflight/upload before TestFlight is set up is a 409", upload, 409);
    // The same routes per Apple platform, before set-up: nothing reaches Apple.
    const platformSigning = await call("GET", P("/api/build/:id/tvos/signing"), { token: newToken, pattern: "/api/build/:app/:platform/signing" });
    record(platformSigning.status === 404 && typeof platformSigning.json?.error === "string", "GET /api/build/:app/:platform/signing explains why it is not ready", `${platformSigning.status} ${platformSigning.json?.error}`);
    const platformUpload = await call("POST", P("/api/build/:id/tvos/testflight/upload"), { token: newToken, body: { version: "0", buildNumber: "0", fileName: "x.ipa", fileSize: 1 }, pattern: "/api/build/:app/:platform/testflight/upload" });
    expectStatus("POST /api/build/:app/:platform/testflight/upload before TestFlight is set up is a 409", platformUpload, 409);
    const fileStatus = await call("GET", P("/api/build/:id/tvos/testflight/upload/unknown-file/status"), { token: newToken, pattern: "/api/build/:app/:platform/testflight/upload/:file/status" });
    expectStatus("GET /api/build/:app/:platform/testflight/upload/:file/status for an unknown file is a 404", fileStatus, 404);
    const fileOperations = await call("POST", P("/api/build/:id/tvos/testflight/upload/unknown-file/operations"), { token: newToken, body: { version: "0", buildNumber: "0", fileSize: 1 }, pattern: "/api/build/:app/:platform/testflight/upload/:file/operations" });
    expectStatus("POST /api/build/:app/:platform/testflight/upload/:file/operations for an unknown file is a 404", fileOperations, 404);

    // The throwaway app has no bundle ID, so neither call reaches Apple.
    const tf = await call("GET", P("/api/dev/apps/:id/testflight"), { pattern: "/api/dev/apps/:id/testflight" });
    expectStatus("GET /api/dev/apps/:id/testflight", tf, 200);
    expectKeys("TestFlight shape", tf.json, ["setUp", "needs", "storeApp", "stage", "url", "invitation", "buildRequest", "profile", "contact", "builds"]);
    record(tf.json?.setUp === false && tf.json?.needs === "bundle-id", "a new app needs its bundle ID first", tf.json?.needs);
    const tfSetUp = await call("POST", P("/api/dev/apps/:id/testflight"), { pattern: "/api/dev/apps/:id/testflight" });
    record(tfSetUp.status === 200 && tfSetUp.json?.needs === "bundle-id", "POST /api/dev/apps/:id/testflight names the missing bundle ID", `${tfSetUp.status} ${tfSetUp.json?.needs}`);
    const tfBuild = await call("POST", P("/api/dev/apps/:id/testflight/build"), { pattern: "/api/dev/apps/:id/testflight/build" });
    expectStatus("POST /api/dev/apps/:id/testflight/build before set-up is a 409", tfBuild, 409);
    const tvTf = await call("GET", P("/api/dev/apps/:id/testflight/tvos"), { pattern: "/api/dev/apps/:id/testflight/:platform" });
    expectStatus("GET /api/dev/apps/:id/testflight/:platform", tvTf, 200);
    record(tvTf.json?.setUp === false && tvTf.json?.needs === "bundle-id", "Apple TV TestFlight needs its bundle ID first", tvTf.json?.needs);
    const tvSetUp = await call("POST", P("/api/dev/apps/:id/testflight/tvos"), { pattern: "/api/dev/apps/:id/testflight/:platform" });
    record(tvSetUp.status === 200 && tvSetUp.json?.needs === "bundle-id", "POST /api/dev/apps/:id/testflight/:platform names the missing bundle ID", `${tvSetUp.status} ${tvSetUp.json?.needs}`);
    const tvBuild = await call("POST", P("/api/dev/apps/:id/testflight/tvos/build"), { pattern: "/api/dev/apps/:id/testflight/:platform/build" });
    expectStatus("POST /api/dev/apps/:id/testflight/:platform/build before set-up is a 409", tvBuild, 409);
    // Without TestFlight, App Store work stops before Apple: status only, then the plain refusal.
    const store = await call("GET", P("/api/dev/apps/:id/appstore/ios"), { pattern: "/api/dev/apps/:id/appstore/:platform" });
    expectStatus("GET /api/dev/apps/:id/appstore/:platform", store, 200);
    expectKeys("App Store shape", store.json, ["platform", "setUp", "needs", "appleAppId", "storeUrl", "links", "step", "stage", "appInfo", "privacy", "version", "screenshots", "review", "build", "submission"]);
    record(store.json?.setUp === false && store.json?.needs === "testflight" && store.json?.stage === "draft", "App Store review needs TestFlight first", store.json?.needs);
    for (const [method, suffix, body] of [["PUT", "", { privacyAnswered: true }], ["POST", "/screenshots"], ["POST", "/submit"], ["POST", "/release"]]) {
      const refused = await call(method, P(`/api/dev/apps/:id/appstore/ios${suffix}`), { body, pattern: `/api/dev/apps/:id/appstore/:platform${suffix}` });
      record(refused.status === 409 && /^Set up TestFlight for this platform first/.test(refused.json?.error ?? ""), `${method} /api/dev/apps/:id/appstore/:platform${suffix} before TestFlight is a 409`, `${refused.status} ${refused.json?.error ?? ""}`);
    }
    // Without TestFlight, Apple Pay stops before Apple too.
    const pay = await call("GET", P("/api/dev/apps/:id/applepay"), { pattern: "/api/dev/apps/:id/applepay" });
    expectStatus("GET /api/dev/apps/:id/applepay", pay, 200);
    expectKeys("Apple Pay shape", pay.json, ["setUp", "needs", "step", "entitlement", "merchant", "certificate", "capability", "profiles"]);
    record(pay.json?.setUp === false && pay.json?.needs === "testflight" && pay.json?.step === null, "Apple Pay needs TestFlight first", pay.json?.needs);
    for (const [suffix, body, pattern = suffix] of [["/merchant", {}], ["/certificate", { csr: "-----BEGIN CERTIFICATE REQUEST-----\nAAAA\n-----END CERTIFICATE REQUEST-----" }], ["/confirm"], ["/profiles"], ["/certificate/unknown/activate", undefined, "/certificate/:certId/activate"]]) {
      const refused = await call("POST", P(`/api/dev/apps/:id/applepay${suffix}`), { body, pattern: `/api/dev/apps/:id/applepay${pattern}` });
      record(refused.status === 409 && /^Set up TestFlight for iPhone and iPad first/.test(refused.json?.error ?? ""), `POST /api/dev/apps/:id/applepay${pattern} before TestFlight is a 409`, `${refused.status} ${refused.json?.error ?? ""}`);
    }
    const noCertificate = await call("GET", P("/api/dev/apps/:id/applepay/certificate/unknown"), { pattern: "/api/dev/apps/:id/applepay/certificate/:certId" });
    expectStatus("GET /api/dev/apps/:id/applepay/certificate/:certId for an unknown certificate is a 404", noCertificate, 404);
    // Without a package name, Google Play work stops before Google: status only, then the plain refusals.
    const play = await call("GET", P("/api/dev/apps/:id/googleplay"), { pattern: "/api/dev/apps/:id/googleplay" });
    expectStatus("GET /api/dev/apps/:id/googleplay", play, 200);
    expectKeys("Google Play shape", play.json, ["setUp", "needs", "serviceAccount", "packageName", "packageFrom", "step", "links", "app", "content", "listing", "graphics", "release", "releases", "testing", "live", "apk"]);
    record(play.json?.packageName === null && play.json?.app?.done === false && play.json?.live?.production === false, "a new app has no Google Play package name yet", JSON.stringify(play.json?.app));
    const noPackage = await call("PUT", P("/api/dev/apps/:id/googleplay"), { body: { app: {} }, pattern: "/api/dev/apps/:id/googleplay" });
    record(noPackage.status === 400 && /^packageName is required/.test(noPackage.json?.error ?? ""), "PUT /api/dev/apps/:id/googleplay without a package name is a 400", `${noPackage.status} ${noPackage.json?.error ?? ""}`);
    const badSection = await call("PUT", P("/api/dev/apps/:id/googleplay"), { body: { colour: "green" }, pattern: "/api/dev/apps/:id/googleplay" });
    expectStatus("PUT /api/dev/apps/:id/googleplay refuses an unknown section", badSection, 400);
    const graphics = await call("POST", P("/api/dev/apps/:id/googleplay/graphics"), { pattern: "/api/dev/apps/:id/googleplay/graphics" });
    record(graphics.status === 409 && /^Check the app record with Google Play first/.test(graphics.json?.error ?? ""), "POST /api/dev/apps/:id/googleplay/graphics before the app record is a 409", `${graphics.status} ${graphics.json?.error ?? ""}`);
    const playRelease = await call("POST", P("/api/dev/apps/:id/googleplay/release"), { body: { track: "internal" }, pattern: "/api/dev/apps/:id/googleplay/release" });
    record(playRelease.status === 409 && /^Finish these steps first: App record, App content, Store listing, Graphics\.$/.test(playRelease.json?.error ?? ""), "POST /api/dev/apps/:id/googleplay/release before the steps is a 409", `${playRelease.status} ${playRelease.json?.error ?? ""}`);
    expectStatus("POST /api/dev/apps/:id/googleplay/release refuses an unknown track", await call("POST", P("/api/dev/apps/:id/googleplay/release"), { body: { track: "staging" }, pattern: "/api/dev/apps/:id/googleplay/release" }), 400);
    // With no package name, version codes are reserved without reading Google Play.
    const codePath = `/api/build/${id}/android/version-code`;
    const codePattern = "/api/build/:app/android/version-code";
    const code = await call("POST", codePath, { token: newToken, body: { version: "0.0.1" }, pattern: codePattern });
    expectStatus("POST /api/build/:app/android/version-code", code, 200);
    const next = await call("POST", codePath, { token: newToken, pattern: codePattern });
    record(Number.isSafeInteger(code.json?.versionCode) && code.json.versionCode >= 1 && next.json?.versionCode === code.json.versionCode + 1 && code.headers.get("cache-control") === "no-store", "version codes go up by one and are not cached", `${code.json?.versionCode} then ${next.json?.versionCode}`);
    expectStatus("version codes refuse the rotated build token", await call("POST", codePath, { token: buildToken, pattern: codePattern }), 401);
    expectStatus("version codes refuse an unknown field", await call("POST", codePath, { token: newToken, body: { build: 3 }, pattern: codePattern }), 400);
    try {
      expectTargets("disable android for version codes", await call("PUT", `/api/dev/apps/${id}/targets/android`, { body: { enabled: false }, pattern: "/api/dev/apps/:id/targets/:target" }), { ...defaultTargets, android: false });
      const disabled = await call("POST", codePath, { token: newToken, pattern: codePattern });
      record(disabled.status === 409 && disabled.json?.error === "Target is disabled.", "version codes refuse a disabled android target", `${disabled.status} ${disabled.text.slice(0, 80)}`);
      const disabledPlay = await call("POST", P("/api/dev/apps/:id/googleplay/graphics"), { pattern: "/api/dev/apps/:id/googleplay/graphics" });
      record(disabledPlay.status === 409 && disabledPlay.json?.error === "Target is disabled.", "Google Play refuses a disabled android target", `${disabledPlay.status} ${disabledPlay.text.slice(0, 80)}`);
    } finally {
      expectTargets("restore android", await call("PUT", `/api/dev/apps/${id}/targets/android`, { body: { enabled: true }, pattern: "/api/dev/apps/:id/targets/:target" }), defaultTargets);
    }
    // An empty contact is refused, so the saved one is never touched.
    const contact = await call("PUT", "/api/dev/review-contact", { body: { firstName: "", lastName: "", email: "", phone: "" } });
    expectStatus("PUT /api/dev/review-contact refuses an empty contact", contact, 400);

    const keys = await call("GET", "/api/dev/keys");
    expectStatus("GET /api/dev/keys", keys, 200);
    const k = keys.json?.keys?.[0];
    record(Array.isArray(keys.json?.keys) && k && !("keyHash" in k) && "prefix" in k, "keys list prefixes, never hashes");
    const audit = await call("GET", "/api/dev/audit");
    expectStatus("GET /api/dev/audit", audit, 200);

    // Browser-only actions must refuse a key.
    for (const [method, path, body] of [["POST", "/api/dev/keys", { name: "x" }], ["PUT", "/api/dev/secrets", {}], ["POST", "/api/dev/signing", {}], ["POST", "/api/dev/googleplay/check", undefined], ["DELETE", "/api/dev/me", {}], ["POST", "/api/dev/keys/revoke-all", undefined]]) {
      const pattern = path.replace(id, ":id");
      const r = await call(method, path, { body, pattern });
      expectStatus(`${method} ${pattern} refuses an API key`, r, 403);
    }
  } finally {
    const del = await call("DELETE", P("/api/dev/apps/:id"), { pattern: "/api/dev/apps/:id" });
    expectStatus("DELETE /api/dev/apps/:id (cleanup)", del, 200);
    const after = await call("GET", P("/api/dev/apps/:id"), { pattern: "/api/dev/apps/:id" });
    expectStatus("the deleted app is gone", after, 404);
  }
}

function coverage() {
  const normalise = (e) => e.replace(/:[a-zA-Z]+/g, ":id");
  const done = new Set([...exercised].map(normalise));
  const documented = documentedEndpoints().map(normalise);
  const notWalked = documented.filter((e) => !done.has(e));
  record(notWalked.length === 0, "every endpoint agents.md lists was called", notWalked.join(", "));
}

console.log(`ourapps live check against ${base}${key ? "" : " (public part only; set OURAPPS_API_KEY for the rest)"}`);
await publicChecks();
if (key) {
  await keyedChecks();
  coverage();
}
console.log(`\n${results.length - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
