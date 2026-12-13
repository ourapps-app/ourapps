// Typed D1 access. Rows are snake_case in SQL and camelCase in code.
import { APP_TARGET_KEYS, MAX_VERSION_CODE, isAppTarget, type AgeRatingAnswers, type AppTarget, type AppTargets, type GooglePlayTrack, type PlayImageKind, type ScreenshotGroup, type ScreenshotPlatform } from "@my/store-shared";
import type { Env } from "./env.js";
import type { ApplePlatform } from "./apple-platform.js";
import { BuildNumberError, numericBuildNumber } from "./build-number.js";

export interface Developer {
  id: string;
  githubId: number;
  githubLogin: string;
  slug: string;
  displayName: string;
  createdAt: string;
  termsAcceptedVersion: string | null;
  termsAcceptedAt: string | null;
  // Who Apple's TestFlight beta review contacts.
  reviewFirstName?: string | null;
  reviewLastName?: string | null;
  reviewEmail?: string | null;
  reviewPhone?: string | null;
}

export interface DeveloperSecrets {
  appleIssuerId?: string;
  appleKeyId?: string;
  applePrivateKey?: string;
  appleTeamId?: string;
  githubToken?: string;
  // PKCS #8 PEM of ourapps' Apple Distribution certificate for this developer.
  signingKey?: string;
  installerSigningKey?: string;
  // The Google Cloud service account key Google Play takes, as JSON with client_email and private_key.
  googleServiceAccount?: string;
  // When each field was last saved, keyed by field name.
  savedAt?: Partial<Record<"appleIssuerId" | "appleKeyId" | "applePrivateKey" | "appleTeamId" | "githubToken" | "signingKey" | "installerSigningKey" | "googleServiceAccount", string>>;
}

export interface BuildRunMetadata {
  runId: string;
  runAttempt: string;
}

export interface VerifiedBuildRun extends BuildRunMetadata {
  repo: string;
  createdAt: string;
  startedAt: string;
}

export interface BuildRunReservation extends VerifiedBuildRun {
  version: string;
  buildNumber: string;
  reservedAt: string;
}

// The Apple Distribution certificate ourapps created; its private key is the signingKey secret.
export interface SigningCertificateRow {
  developerId: string;
  certificateId: string;
  name: string;
  serialNumber: string;
  certificateBase64: string;
  expirationDate: string | null;
  createdAt: string;
}

export interface AppRow {
  deliveryMode?: "testing" | "stores";
  targets?: AppTargets;
  platform?: ApplePlatform;
  nativeMac?: boolean;
  id: string;
  developerId: string;
  name: string;
  tagline: string;
  description: string;
  whatsNew: string;
  size: string;
  minOs: string;
  ageNote: string;
  privacySummary: string;
  iconUrl: string;
  screenshots: string[];
  screenshotsByPlatform: Partial<Record<ScreenshotPlatform, string[]>>;
  repo: string;
  manifestUrl: string;
  bundleId: string;
  // The Android application ID, the package name of the app in Play Console.
  androidPackage: string;
  showOnPage: boolean;
  // TestFlight: the App Store Connect app, its external group and public link, and the App Store profile.
  ascAppId?: string | null;
  betaGroupId?: string | null;
  testflightUrl?: string | null;
  storeProfileId?: string | null;
  storeProfileUuid?: string | null;
  storeProfileName?: string | null;
  storeProfileBase64?: string | null;
  // What the public invitation page said when last checked, and when.
  testflightLinkState?: LinkState | null;
  testflightCheckedAt?: string | null;
  iosOnMac?: number | null;
  iosOnMacCheckedAt?: string | null;
  // When ourapps last asked the repository for a build, and why that failed if it did.
  buildRequestedAt?: string | null;
  buildRequestError?: string | null;
  buildTokenHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinkRow {
  id: string;
  appId: string;
  developerId: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export type KeyScope = "read" | "manage";

export interface ApiKeyRow {
  id: string;
  developerId: string;
  name: string;
  prefix: string;
  keyHash: string;
  scope: KeyScope;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface AuditRow {
  id: number;
  developerId: string;
  event: string;
  detail: string;
  country: string | null;
  createdAt: string;
}

// A build from upload to friends: uploading (reserved at Apple), uploaded (bytes sent), processing,
// in-review (in the friends' group, with Apple's beta review), approved (being made available),
// open (friends can install it); rejected, failed, expired end it.
export type TestflightState = "uploading" | "uploaded" | "processing" | "in-review" | "approved" | "open" | "rejected" | "failed" | "expired";

// What testflight.apple.com shows for the public link: open, "isn't accepting any new testers", "is full", or no such link.
export type LinkState = "open" | "not-accepting" | "full" | "missing";

export interface TestflightBuildRow {
  platform?: ApplePlatform;
  id: number;
  appId: string;
  version: string;
  buildNumber: string;
  uploadId: string | null;
  uploadFileId: string | null;
  buildId: string | null;
  whatsNew: string | null;
  state: TestflightState;
  message: string | null;
  // Apple's external beta state, when the review was asked for, when testers were notified, and when the build expires.
  appleState?: string | null;
  submittedAt?: string | null;
  notifiedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// App Store review: draft (not submitted), waiting and in-review at Apple, rejected, pending-release (approved, the
// developer releases it), releasing (Apple is putting it on the store), ready (on the App Store).
export type AppStoreStage = "draft" | "waiting" | "in-review" | "rejected" | "pending-release" | "releasing" | "ready";
export type ReleaseType = "AFTER_APPROVAL" | "MANUAL";

export interface AppStoreInfo {
  category: string;
  ageRating: AgeRatingAnswers;
  thirdPartyContent: boolean;
  // The developer's own policy address; empty means the default policy ourapps serves.
  privacyPolicyUrl: string;
}

export interface DefaultPolicy {
  collects: string[];
  storage: "device" | "servers";
  contactEmail: string;
  developerName: string;
}

export interface AppStoreAppRow {
  appId: string;
  listing: "public" | "unlisted";
  unlistedGrantedAt: string | null;
  info: AppStoreInfo | null;
  policyId: string | null;
  policy: DefaultPolicy | null;
  privacyConfirmedAt: string | null;
  // The App Store Connect app the information was last written to.
  infoSyncedTo: string | null;
  updatedAt: string;
}

export interface AppStoreDraft {
  version: string;
  description: string;
  keywords: string;
  supportUrl: string;
  copyright: string;
  whatsNew: string;
  review: { firstName: string; lastName: string; email: string; phone: string; notes: string };
  buildNumber: string | null;
}

// What Apple holds for the draft: the version whose text and review details it has, and the attached build.
export interface AppStoreSynced {
  version?: string;
  localizationId?: string;
  firstVersion?: boolean;
  review?: string;
  buildId?: string;
}

export interface ScreenshotItem {
  url: string;
  group: string | null;
  width?: number;
  height?: number;
  // The library image ourapps uploaded for it and the placement that puts it on the version.
  imageId?: string;
  placementId?: string;
  done: boolean;
  error?: string;
}

export interface ScreenshotState {
  version: string;
  source: string;
  runsOnIpad: boolean;
  items: ScreenshotItem[];
  // Apple's placement groups for the platform, from its reference data or the fallback table.
  groups: ScreenshotGroup[];
  groupsFrom: "apple" | "fallback";
  libraryId: string | null;
  // Images ourapps uploaded for earlier screenshots, deleted once nothing places them.
  previous: string[];
  // The version's earlier screenshot placements removed; the placements put in order; Apple's processing read back.
  cleared: boolean;
  ordered: boolean;
  checked: boolean;
  processing: number;
}

export interface AppStoreVersionRow {
  appId: string;
  platform: ApplePlatform;
  draft: AppStoreDraft;
  synced: AppStoreSynced;
  screenshots: ScreenshotState | null;
  errors: Partial<Record<string, string>>;
  appleAppId: string | null;
  appleVersionId: string | null;
  submissionId: string | null;
  stage: AppStoreStage;
  appleState: string | null;
  releaseType: ReleaseType;
  message: string | null;
  // The newest version on the App Store, kept while the next one is prepared.
  liveVersion: string | null;
  submittedAt: string | null;
  checkedAt: string | null;
  releasedAt: string | null;
  updatedAt: string;
}

export type ApplePayStep = "merchant" | "certificate" | "capability" | "profiles";

export interface ApplePayAppRow {
  appId: string;
  // Apple's id for the merchant identifier, the identifier, and its name; null until one is chosen.
  merchantId: string | null;
  merchantIdentifier: string | null;
  merchantName: string | null;
  // The App IDs whose Apple Pay capability ourapps turned on, with Apple's id and the platforms each serves.
  appIds: { id: string; identifier: string; platforms: ApplePlatform[] }[];
  capabilityAt: string | null;
  // When the developer confirmed ticking the merchant identifier on those App IDs, which Apple's API cannot do.
  tickedAt: string | null;
  profilesAt: string | null;
  errors: Partial<Record<ApplePayStep, string>>;
  updatedAt: string;
}

export interface ApplePayCertificateRow {
  certificateId: string;
  appId: string;
  merchantId: string;
  name: string;
  serialNumber: string;
  certificateBase64: string;
  expirationDate: string | null;
  // Apple uses one certificate of a merchant at a time; null when Apple did not say.
  activated: boolean | null;
  createdAt: string;
}

export interface GooglePlayListing {
  title: string;
  shortDescription: string;
  fullDescription: string;
  contactEmail: string;
  contactWebsite: string;
  featureGraphicUrl: string;
  tabletScreenshots: string[];
}

export interface GooglePlayGraphic {
  kind: PlayImageKind;
  url: string;
  width?: number;
  height?: number;
  done: boolean;
  error?: string;
}

// The graphics written into one open edit, committed together once every image is in.
export interface GooglePlayGraphics {
  source: string;
  items: GooglePlayGraphic[];
  editId: string | null;
  editExpiresAt: number | null;
  // Image types whose earlier images were deleted in this edit.
  cleared: string[];
  committed: boolean;
  // What Google Play needs that the images do not give; while any is missing nothing is committed.
  missing: string[];
}

export interface GooglePlayAppRow {
  appId: string;
  foundPackage: string | null;
  foundAt: string | null;
  contentConfirmedAt: string | null;
  // The listing as saved, with the default language Google Play holds once it has been written there.
  listing: (GooglePlayListing & { language?: string }) | null;
  listingSyncedAt: string | null;
  // The developer's own policy address, empty for the default policy ourapps serves, null until answered.
  policyUrl: string | null;
  graphics: GooglePlayGraphics | null;
  testingLink: boolean;
  firstClosedAt: string | null;
  errors: Partial<Record<string, string>>;
  updatedAt: string;
}

// A release ourapps committed: sent (Google has it), not-sent (held until sent for review in Play Console), in-review,
// approved (waiting to be published in Play Console), rejected, draft, live (published on its track), replaced.
export type GooglePlayStage = "sent" | "not-sent" | "in-review" | "approved" | "rejected" | "draft" | "live" | "replaced";

export interface GooglePlayReleaseRow {
  id: number;
  appId: string;
  track: GooglePlayTrack;
  version: string;
  versionCode: number;
  bundleUrl: string;
  status: "completed" | "inProgress" | "draft";
  userFraction: number | null;
  stage: GooglePlayStage;
  googleState: string | null;
  message: string | null;
  committedAt: string;
  checkedAt: string | null;
  liveAt: string | null;
  updatedAt: string;
}

// Google Play's signed universal APK of a version code ourapps released; downloadId is null until Google has generated it.
export interface GooglePlayApkRow {
  appId: string;
  versionCode: number;
  version: string;
  downloadId: string | null;
  certificateSha256: string | null;
  error: string | null;
  foundAt: string | null;
  checkedAt: string | null;
  createdAt: string;
}

type Raw = Record<string, unknown>;

function camel(key: string): string {
  return key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

function row<T>(raw: Raw | null, convert: (r: Raw) => Raw = (r) => r): T | null {
  if (!raw) return null;
  const out: Raw = {};
  for (const [k, v] of Object.entries(raw)) out[camel(k)] = v;
  return convert(out) as T;
}

const appConvert = (r: Raw): Raw => ({
  ...Object.fromEntries(Object.entries(r).filter(([key]) => !APP_TARGET_KEYS.some((target) => key === `target${target[0].toUpperCase()}${target.slice(1)}`))),
  screenshots: JSON.parse(r.screenshots as string),
  screenshotsByPlatform: JSON.parse((r.screenshotsByPlatform as string | undefined) ?? "{}"),
  showOnPage: r.showOnPage === 1,
  targets: Object.fromEntries(APP_TARGET_KEYS.map((key) => [key, r[`target${key[0].toUpperCase()}${key.slice(1)}`] === 1])),
});

const appStoreAppConvert = (r: Raw): Raw => {
  const { infoJson, policyJson, ...rest } = r;
  return { ...rest, info: infoJson ? JSON.parse(infoJson as string) : null, policy: policyJson ? JSON.parse(policyJson as string) : null };
};

const appStoreVersionConvert = (r: Raw): Raw => {
  const { draftJson, syncedJson, screenshotsJson, errorsJson, ...rest } = r;
  return { ...rest, draft: JSON.parse(draftJson as string), synced: JSON.parse(syncedJson as string), screenshots: screenshotsJson ? JSON.parse(screenshotsJson as string) : null, errors: JSON.parse(errorsJson as string) };
};

const applePayAppConvert = (r: Raw): Raw => {
  const { appIdsJson, errorsJson, ...rest } = r;
  return { ...rest, appIds: JSON.parse(appIdsJson as string), errors: JSON.parse(errorsJson as string) };
};

const applePayCertificateConvert = (r: Raw): Raw => ({ ...r, activated: r.activated === null || r.activated === undefined ? null : r.activated === 1 });

const googlePlayAppConvert = (r: Raw): Raw => {
  const { listingJson, graphicsJson, errorsJson, ...rest } = r;
  return { ...rest, testingLink: r.testingLink === 1, listing: listingJson ? JSON.parse(listingJson as string) : null, graphics: graphicsJson ? JSON.parse(graphicsJson as string) : null, errors: JSON.parse(errorsJson as string) };
};

export class Db {
  constructor(private d1: D1Database) {}

  static from(env: Env): Db {
    return new Db(env.DB);
  }

  // Developers

  async developerById(id: string): Promise<Developer | null> {
    return row<Developer>(await this.d1.prepare("SELECT * FROM developers WHERE id = ?").bind(id).first());
  }

  async developerByGithubId(githubId: number): Promise<Developer | null> {
    return row<Developer>(await this.d1.prepare("SELECT * FROM developers WHERE github_id = ?").bind(githubId).first());
  }

  async developerBySlug(slug: string): Promise<Developer | null> {
    return row<Developer>(await this.d1.prepare("SELECT * FROM developers WHERE slug = ?").bind(slug).first());
  }

  async insertDeveloper(dev: Developer): Promise<void> {
    await this.d1
      .prepare("INSERT INTO developers (id, github_id, github_login, slug, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(dev.id, dev.githubId, dev.githubLogin, dev.slug, dev.displayName, dev.createdAt)
      .run();
  }

  async updateDeveloper(id: string, slug: string, displayName: string): Promise<void> {
    await this.d1.prepare("UPDATE developers SET slug = ?, display_name = ? WHERE id = ?").bind(slug, displayName, id).run();
  }

  async acceptTerms(id: string, version: string, now: string): Promise<void> {
    await this.d1.prepare("UPDATE developers SET terms_accepted_version = ?, terms_accepted_at = ? WHERE id = ?").bind(version, now, id).run();
  }

  // Removes the developer and, through cascades, their secrets, sessions, keys, apps, links and TestFlight records.
  async deleteDeveloper(id: string): Promise<void> {
    await this.d1.batch([
      this.d1.prepare("DELETE FROM audit_log WHERE developer_id = ?").bind(id),
      this.d1.prepare("DELETE FROM links WHERE developer_id = ?").bind(id),
      this.d1.prepare("DELETE FROM developers WHERE id = ?").bind(id),
    ]);
  }

  async secretsBlob(developerId: string): Promise<string | null> {
    const r = await this.d1.prepare("SELECT blob FROM developer_secrets WHERE developer_id = ?").bind(developerId).first<{ blob: string }>();
    return r?.blob ?? null;
  }

  async putSecretsBlob(developerId: string, blob: string, now: string): Promise<void> {
    await this.d1
      .prepare("INSERT INTO developer_secrets (developer_id, blob, updated_at) VALUES (?, ?, ?) ON CONFLICT(developer_id) DO UPDATE SET blob = excluded.blob, updated_at = excluded.updated_at")
      .bind(developerId, blob, now)
      .run();
  }

  // Sessions

  async insertSession(id: string, developerId: string, expiresAt: string): Promise<void> {
    await this.d1.prepare("INSERT INTO sessions (id, developer_id, expires_at) VALUES (?, ?, ?)").bind(id, developerId, expiresAt).run();
  }

  async sessionDeveloper(id: string, now: string): Promise<Developer | null> {
    return row<Developer>(
      await this.d1.prepare("SELECT d.* FROM sessions s JOIN developers d ON d.id = s.developer_id WHERE s.id = ? AND s.expires_at > ?").bind(id, now).first(),
    );
  }

  async renameSession(from: string, to: string): Promise<void> {
    await this.d1.prepare("UPDATE sessions SET id = ? WHERE id = ?").bind(to, from).run();
  }

  async deleteSession(id: string): Promise<void> {
    await this.d1.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
  }

  async deleteSessionsFor(developerId: string): Promise<number> {
    const res = await this.d1.prepare("DELETE FROM sessions WHERE developer_id = ?").bind(developerId).run();
    return res.meta.changes ?? 0;
  }

  async deleteExpiredSessions(now: string): Promise<void> {
    await this.d1.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
  }

  // Apps

  async appById(id: string): Promise<AppRow | null> {
    return row<AppRow>(await this.d1.prepare("SELECT * FROM apps WHERE id = ?").bind(id).first(), appConvert);
  }

  async appTargets(id: string): Promise<AppTargets> {
    const app = await this.appById(id);
    if (!app?.targets) throw new Error("Could not read app targets.");
    return app.targets;
  }

  async setAppTarget(id: string, target: AppTarget, enabled: boolean): Promise<AppTargets> {
    if (!isAppTarget(target)) throw new Error("Unknown target.");
    await this.d1.prepare(`UPDATE apps SET target_${target} = ? WHERE id = ?`).bind(enabled ? 1 : 0, id).run();
    return this.appTargets(id);
  }

  async appsByDeveloper(developerId: string, onlyShown = false): Promise<AppRow[]> {
    const sql = `SELECT * FROM apps WHERE developer_id = ?${onlyShown ? " AND show_on_page = 1" : ""} ORDER BY name`;
    const res = await this.d1.prepare(sql).bind(developerId).all<Raw>();
    return res.results.map((r) => row<AppRow>(r, appConvert)!);
  }

  async insertApp(app: AppRow): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO apps (id, developer_id, name, tagline, description, whats_new, size, min_os, age_note, privacy_summary, icon_url, screenshots, screenshots_by_platform, repo, manifest_url, bundle_id, android_package, show_on_page, build_token_hash, created_at, updated_at, delivery_mode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        app.id, app.developerId, app.name, app.tagline, app.description, app.whatsNew, app.size, app.minOs, app.ageNote, app.privacySummary,
        app.iconUrl, JSON.stringify(app.screenshots), JSON.stringify(app.screenshotsByPlatform), app.repo, app.manifestUrl, app.bundleId, app.androidPackage ?? "", app.showOnPage ? 1 : 0, app.buildTokenHash, app.createdAt, app.updatedAt, app.deliveryMode ?? "testing",
      )
      .run();
  }

  async updateApp(app: AppRow): Promise<void> {
    await this.d1
      .prepare(
        `UPDATE apps SET name = ?, tagline = ?, description = ?, whats_new = ?, size = ?, min_os = ?, age_note = ?, privacy_summary = ?, icon_url = ?, screenshots = ?, screenshots_by_platform = ?, repo = ?, manifest_url = ?, bundle_id = ?, android_package = ?, show_on_page = ?, build_token_hash = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        app.name, app.tagline, app.description, app.whatsNew, app.size, app.minOs, app.ageNote, app.privacySummary, app.iconUrl, JSON.stringify(app.screenshots), JSON.stringify(app.screenshotsByPlatform),
        app.repo, app.manifestUrl, app.bundleId, app.androidPackage ?? "", app.showOnPage ? 1 : 0, app.buildTokenHash, app.updatedAt, app.id,
      )
      .run();
  }

  async setDeliveryMode(id: string, mode: "testing" | "stores"): Promise<void> {
    await this.d1.prepare("UPDATE apps SET delivery_mode = ? WHERE id = ?").bind(mode, id).run();
  }

  async rehashBuildToken(id: string, hash: string): Promise<void> {
    await this.d1.prepare("UPDATE apps SET build_token_hash = ? WHERE id = ?").bind(hash, id).run();
  }

  async deleteApp(id: string): Promise<void> {
    await this.d1.prepare("DELETE FROM apps WHERE id = ?").bind(id).run();
  }

  // Links

  async linkById(id: string): Promise<LinkRow | null> {
    return row<LinkRow>(await this.d1.prepare("SELECT * FROM links WHERE id = ?").bind(id).first());
  }

  async linksByApp(appId: string): Promise<LinkRow[]> {
    const res = await this.d1.prepare("SELECT * FROM links WHERE app_id = ? ORDER BY created_at DESC").bind(appId).all<Raw>();
    return res.results.map((r) => row<LinkRow>(r)!);
  }

  async insertLink(link: LinkRow): Promise<void> {
    await this.d1
      .prepare("INSERT INTO links (id, app_id, developer_id, label, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(link.id, link.appId, link.developerId, link.label, link.createdAt, link.expiresAt, link.revokedAt)
      .run();
  }

  async revokeLink(id: string, now: string): Promise<void> {
    await this.d1.prepare("UPDATE links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, id).run();
  }

  async renameLink(id: string, label: string): Promise<void> {
    await this.d1.prepare("UPDATE links SET label = ? WHERE id = ?").bind(label, id).run();
  }

  async deleteLink(id: string): Promise<void> {
    await this.d1.prepare("DELETE FROM links WHERE id = ?").bind(id).run();
  }

  // API keys

  async apiKeyByHash(hashes: string[]): Promise<ApiKeyRow | null> {
    const marks = hashes.map(() => "?").join(", ");
    return row<ApiKeyRow>(await this.d1.prepare(`SELECT * FROM api_keys WHERE key_hash IN (${marks}) AND revoked_at IS NULL`).bind(...hashes).first());
  }

  async rehashApiKey(id: string, hash: string): Promise<void> {
    await this.d1.prepare("UPDATE api_keys SET key_hash = ? WHERE id = ?").bind(hash, id).run();
  }

  async apiKeysByDeveloper(developerId: string): Promise<ApiKeyRow[]> {
    const res = await this.d1.prepare("SELECT * FROM api_keys WHERE developer_id = ? AND revoked_at IS NULL ORDER BY created_at DESC").bind(developerId).all<Raw>();
    return res.results.map((r) => row<ApiKeyRow>(r)!);
  }

  async insertApiKey(k: ApiKeyRow): Promise<void> {
    await this.d1
      .prepare("INSERT INTO api_keys (id, developer_id, name, prefix, key_hash, scope, created_at, expires_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(k.id, k.developerId, k.name, k.prefix, k.keyHash, k.scope, k.createdAt, k.expiresAt, k.lastUsedAt, k.revokedAt)
      .run();
  }

  async revokeAllApiKeys(developerId: string, now: string): Promise<number> {
    const res = await this.d1.prepare("UPDATE api_keys SET revoked_at = ? WHERE developer_id = ? AND revoked_at IS NULL").bind(now, developerId).run();
    return res.meta.changes ?? 0;
  }

  // Audit log

  async insertAudit(a: Omit<AuditRow, "id">): Promise<void> {
    await this.d1.prepare("INSERT INTO audit_log (developer_id, event, detail, country, created_at) VALUES (?, ?, ?, ?, ?)").bind(a.developerId, a.event, a.detail, a.country, a.createdAt).run();
  }

  async auditFor(developerId: string, limit = 50): Promise<AuditRow[]> {
    const res = await this.d1.prepare("SELECT * FROM audit_log WHERE developer_id = ? ORDER BY id DESC LIMIT ?").bind(developerId, limit).all<Raw>();
    return res.results.map((r) => row<AuditRow>(r)!);
  }

  async touchApiKey(id: string, now: string): Promise<void> {
    await this.d1.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").bind(now, id).run();
  }

  async revokeApiKey(id: string, developerId: string, now: string): Promise<boolean> {
    const res = await this.d1.prepare("UPDATE api_keys SET revoked_at = ? WHERE id = ? AND developer_id = ? AND revoked_at IS NULL").bind(now, id, developerId).run();
    return (res.meta.changes ?? 0) > 0;
  }

  // TestFlight

  async setReviewContact(id: string, c: { firstName: string; lastName: string; email: string; phone: string }): Promise<void> {
    await this.d1.prepare("UPDATE developers SET review_first_name = ?, review_last_name = ?, review_email = ?, review_phone = ? WHERE id = ?").bind(c.firstName, c.lastName, c.email, c.phone, id).run();
  }

  async setAppTestflight(app: AppRow): Promise<void> {
    if (app.platform && app.platform !== "ios") {
      const { ascAppId, betaGroupId, testflightUrl, storeProfileId, storeProfileUuid, storeProfileName, storeProfileBase64, testflightLinkState, testflightCheckedAt, buildRequestedAt, buildRequestError, nativeMac } = app;
      const state = { ascAppId, betaGroupId, testflightUrl, storeProfileId, storeProfileUuid, storeProfileName, storeProfileBase64, testflightLinkState, testflightCheckedAt, buildRequestedAt, buildRequestError, nativeMac };
      await this.d1.prepare("INSERT INTO app_testflight_platforms (app_id, platform, state_json, checked_at) VALUES (?, ?, ?, ?) ON CONFLICT(app_id, platform) DO UPDATE SET state_json = excluded.state_json, checked_at = excluded.checked_at").bind(app.id, app.platform, JSON.stringify(state), testflightCheckedAt ?? null).run();
      return;
    }
    await this.d1
      .prepare("UPDATE apps SET asc_app_id = ?, beta_group_id = ?, testflight_url = ?, store_profile_id = ?, store_profile_uuid = ?, store_profile_name = ?, store_profile_base64 = ? WHERE id = ?")
      .bind(app.ascAppId ?? null, app.betaGroupId ?? null, app.testflightUrl ?? null, app.storeProfileId ?? null, app.storeProfileUuid ?? null, app.storeProfileName ?? null, app.storeProfileBase64 ?? null, app.id)
      .run();
  }

  async platformApp(app: AppRow, platform: ApplePlatform): Promise<AppRow> {
    if (platform === "ios") return { ...app, platform };
    const saved = await this.d1.prepare("SELECT state_json FROM app_testflight_platforms WHERE app_id = ? AND platform = ?").bind(app.id, platform).first<{ state_json: string }>();
    return { ...app, ascAppId: null, betaGroupId: null, testflightUrl: null, storeProfileId: null, storeProfileUuid: null, storeProfileName: null, storeProfileBase64: null, testflightLinkState: null, testflightCheckedAt: null, buildRequestedAt: null, buildRequestError: null, nativeMac: false, ...(saved ? JSON.parse(saved.state_json) : {}), targets: app.targets, platform };
  }

  async setLinkState(appId: string, state: LinkState | null, at: string): Promise<void> {
    await this.d1.prepare("UPDATE apps SET testflight_link_state = ?, testflight_checked_at = ? WHERE id = ?").bind(state, at, appId).run();
  }

  async setIosOnMac(appId: string, allowed: boolean | null, at: string): Promise<void> {
    await this.d1.prepare("UPDATE apps SET ios_on_mac = ?, ios_on_mac_checked_at = ? WHERE id = ?").bind(allowed === null ? null : allowed ? 1 : 0, at, appId).run();
  }

  async setBuildRequest(appId: string, at: string, error: string | null): Promise<void> {
    await this.d1.prepare("UPDATE apps SET build_requested_at = ?, build_request_error = ? WHERE id = ?").bind(at, error, appId).run();
  }

  // Least recently checked first, so the schedule reaches every app in turn.
  async appsWithTestflight(): Promise<AppRow[]> {
    const res = await this.d1.prepare("SELECT * FROM apps WHERE asc_app_id IS NOT NULL ORDER BY testflight_checked_at").all<Raw>();
    const platforms = await this.d1.prepare("SELECT app_id, platform FROM app_testflight_platforms ORDER BY checked_at").all<{ app_id: string; platform: ApplePlatform }>();
    const apps = res.results.map((r) => row<AppRow>(r, appConvert)!);
    for (const p of platforms.results) {
      const base = await this.appById(p.app_id);
      if (base) apps.push(await this.platformApp(base, p.platform));
    }
    return apps.sort((a, b) => (a.testflightCheckedAt ?? "").localeCompare(b.testflightCheckedAt ?? ""));
  }

  async insertTestflightBuild(b: Omit<TestflightBuildRow, "id">): Promise<number> {
    const res = await this.d1
      .prepare("INSERT INTO testflight_builds (app_id, version, build_number, upload_id, upload_file_id, build_id, whats_new, state, message, created_at, updated_at, platform) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(b.appId, b.version, b.buildNumber, b.uploadId, b.uploadFileId, b.buildId, b.whatsNew, b.state, b.message, b.createdAt, b.updatedAt, b.platform ?? "ios")
      .run();
    return Number(res.meta.last_row_id);
  }

  async testflightBuild(appId: string, fileId: string, platform: ApplePlatform = "ios"): Promise<TestflightBuildRow | null> {
    return row<TestflightBuildRow>(await this.d1.prepare("SELECT * FROM testflight_builds WHERE app_id = ? AND upload_file_id = ? AND platform = ?").bind(appId, fileId, platform).first());
  }

  async setUploadFile(id: number, fileId: string): Promise<void> {
    await this.d1.prepare("UPDATE testflight_builds SET upload_file_id = ? WHERE id = ?").bind(fileId, id).run();
  }

  async testflightBuilds(appId: string, limit = 5, platform: ApplePlatform = "ios"): Promise<TestflightBuildRow[]> {
    const res = await this.d1.prepare("SELECT * FROM testflight_builds WHERE app_id = ? AND platform = ? ORDER BY id DESC LIMIT ?").bind(appId, platform, limit).all<Raw>();
    return res.results.map((r) => row<TestflightBuildRow>(r)!);
  }

  async reserveBuildNumber(appId: string, platform: "macos" | "tvos", version: string, appleMaximum: number, check?: () => Promise<void>): Promise<number> {
    const local = await this.d1.prepare("SELECT MAX(CAST(build_number AS INTEGER)) AS maximum, SUM(CASE WHEN build_number = '' OR build_number GLOB '*[^0-9]*' THEN 1 ELSE 0 END) AS invalid FROM testflight_builds WHERE app_id = ? AND platform = ? AND version = ?")
      .bind(appId, platform, version).first<{ maximum: number | null; invalid: number | null }>();
    if (local?.invalid) throw new BuildNumberError("A local Apple build number is not an integer; an automatic build number cannot be reserved.");
    const seed = Math.max(numericBuildNumber(String(appleMaximum)), numericBuildNumber(String(local?.maximum ?? 0)));
    if (seed >= Number.MAX_SAFE_INTEGER) throw new BuildNumberError("The Apple build number range is exhausted; an automatic build number cannot be reserved.");
    await check?.();
    const reserved = await this.d1.prepare("INSERT INTO build_number_reservations (app_id, platform, version, counter) VALUES (?, ?, ?, ?) ON CONFLICT (app_id, platform, version) DO UPDATE SET counter = MAX(build_number_reservations.counter + 1, excluded.counter) WHERE build_number_reservations.counter < 9007199254740991 RETURNING counter")
      .bind(appId, platform, version, seed + 1).first<{ counter: number }>();
    if (!reserved || !Number.isSafeInteger(reserved.counter)) throw new BuildNumberError("The Apple build number range is exhausted; an automatic build number cannot be reserved.");
    return reserved.counter;
  }

  async buildRunReservation(appId: string, platform: ApplePlatform, repo: string, metadata: BuildRunMetadata): Promise<BuildRunReservation | null> {
    return (await this.buildRunReservations(appId, platform, repo, [metadata]))[0] ?? null;
  }

  async buildRunReservations(appId: string, platform: ApplePlatform, repo: string, runs: BuildRunMetadata[]): Promise<BuildRunReservation[]> {
    if (!runs.length) return [];
    const match = runs.map(() => "(run_id = ? AND run_attempt = ?)").join(" OR ");
    const found = await this.d1.prepare(`SELECT version, build_number AS buildNumber, github_repo AS repo, run_id AS runId, run_attempt AS runAttempt, run_created_at AS createdAt, run_started_at AS startedAt, reserved_at AS reservedAt FROM build_run_reservations WHERE app_id = ? AND platform = ? AND github_repo = ? AND (${match})`)
      .bind(appId, platform, repo.toLowerCase(), ...runs.flatMap((run) => [run.runId, run.runAttempt])).all<BuildRunReservation>();
    return found.results;
  }

  async associateBuildRun(appId: string, platform: "macos" | "tvos", version: string, buildNumber: string, run: VerifiedBuildRun, reservedAt: string): Promise<BuildRunReservation> {
    await this.d1.prepare("INSERT INTO build_run_reservations (app_id, platform, version, build_number, github_repo, run_id, run_attempt, run_created_at, run_started_at, reserved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (app_id, platform, github_repo, run_id, run_attempt) DO NOTHING")
      .bind(appId, platform, version, buildNumber, run.repo.toLowerCase(), run.runId, run.runAttempt, run.createdAt, run.startedAt, reservedAt).run();
    const saved = await this.buildRunReservation(appId, platform, run.repo, run);
    if (!saved) throw new Error("Build run association was not saved.");
    return saved;
  }

  async hasBuildUpload(appId: string, platform: ApplePlatform, version: string, buildNumber: string, notBefore: string): Promise<boolean> {
    return Boolean(await this.d1.prepare("SELECT 1 AS found FROM testflight_builds WHERE app_id = ? AND platform = ? AND version = ? AND build_number = ? AND julianday(created_at) >= julianday(?) LIMIT 1")
      .bind(appId, platform, version, buildNumber, notBefore).first());
  }

  // Builds still on their way to friends, least recently checked first; optionally one app's only.
  async pendingTestflightBuilds(appId?: string, platform: ApplePlatform = "ios"): Promise<TestflightBuildRow[]> {
    const states = "state IN ('uploaded', 'processing', 'in-review', 'approved')";
    const res = appId
      ? await this.d1.prepare(`SELECT * FROM testflight_builds WHERE ${states} AND app_id = ? AND platform = ? ORDER BY updated_at LIMIT 5`).bind(appId, platform).all<Raw>()
      : await this.d1.prepare(`SELECT * FROM testflight_builds WHERE ${states} ORDER BY updated_at LIMIT 20`).all<Raw>();
    return res.results.map((r) => row<TestflightBuildRow>(r)!);
  }

  // The newest build friends can install through TestFlight.
  async latestOpenBuild(appId: string, platform: ApplePlatform = "ios", now = new Date().toISOString()): Promise<TestflightBuildRow | null> {
    return row<TestflightBuildRow>(await this.d1.prepare("SELECT * FROM testflight_builds WHERE app_id = ? AND platform = ? AND state = 'open' AND (expires_at IS NULL OR expires_at > ?) ORDER BY id DESC LIMIT 1").bind(appId, platform, now).first());
  }

  async updateTestflightBuild(b: TestflightBuildRow): Promise<void> {
    await this.d1
      .prepare("UPDATE testflight_builds SET build_id = ?, whats_new = ?, state = ?, message = ?, apple_state = ?, submitted_at = ?, notified_at = ?, expires_at = ?, updated_at = ? WHERE id = ?")
      .bind(b.buildId, b.whatsNew, b.state, b.message, b.appleState ?? null, b.submittedAt ?? null, b.notifiedAt ?? null, b.expiresAt ?? null, b.updatedAt, b.id)
      .run();
  }

  // App Store review

  async appStoreApp(appId: string): Promise<AppStoreAppRow | null> {
    return row<AppStoreAppRow>(await this.d1.prepare("SELECT * FROM app_store_apps WHERE app_id = ?").bind(appId).first(), appStoreAppConvert);
  }

  async putAppStoreApp(a: AppStoreAppRow): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO app_store_apps (app_id, listing, unlisted_granted_at, info_json, policy_id, policy_json, privacy_confirmed_at, info_synced_to, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(app_id) DO UPDATE SET listing = excluded.listing, unlisted_granted_at = excluded.unlisted_granted_at, info_json = excluded.info_json, policy_id = excluded.policy_id,
         policy_json = excluded.policy_json, privacy_confirmed_at = excluded.privacy_confirmed_at, info_synced_to = excluded.info_synced_to, updated_at = excluded.updated_at`,
      )
      .bind(a.appId, a.listing, a.unlistedGrantedAt, a.info ? JSON.stringify(a.info) : null, a.policyId, a.policy ? JSON.stringify(a.policy) : null, a.privacyConfirmedAt, a.infoSyncedTo, a.updatedAt)
      .run();
  }

  async appStoreVersion(appId: string, platform: ApplePlatform): Promise<AppStoreVersionRow | null> {
    return row<AppStoreVersionRow>(await this.d1.prepare("SELECT * FROM app_store_versions WHERE app_id = ? AND platform = ?").bind(appId, platform).first(), appStoreVersionConvert);
  }

  async putAppStoreVersion(v: AppStoreVersionRow): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO app_store_versions (app_id, platform, draft_json, synced_json, screenshots_json, errors_json, apple_app_id, apple_version_id, submission_id, stage, apple_state, release_type, message, live_version, submitted_at, checked_at, released_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(app_id, platform) DO UPDATE SET draft_json = excluded.draft_json, synced_json = excluded.synced_json, screenshots_json = excluded.screenshots_json, errors_json = excluded.errors_json,
         apple_app_id = excluded.apple_app_id, apple_version_id = excluded.apple_version_id, submission_id = excluded.submission_id, stage = excluded.stage, apple_state = excluded.apple_state,
         release_type = excluded.release_type, message = excluded.message, live_version = excluded.live_version, submitted_at = excluded.submitted_at, checked_at = excluded.checked_at,
         released_at = excluded.released_at, updated_at = excluded.updated_at`,
      )
      .bind(
        v.appId, v.platform, JSON.stringify(v.draft), JSON.stringify(v.synced), v.screenshots ? JSON.stringify(v.screenshots) : null, JSON.stringify(v.errors), v.appleAppId, v.appleVersionId, v.submissionId,
        v.stage, v.appleState, v.releaseType, v.message, v.liveVersion, v.submittedAt, v.checkedAt, v.releasedAt, v.updatedAt,
      )
      .run();
  }

  // Versions with Apple's App Review or on their way to the store, least recently checked first.
  async followedAppStoreVersions(limit = 4): Promise<AppStoreVersionRow[]> {
    const res = await this.d1
      .prepare("SELECT * FROM app_store_versions WHERE stage IN ('waiting', 'in-review', 'rejected', 'pending-release', 'releasing') AND apple_version_id IS NOT NULL ORDER BY checked_at LIMIT ?")
      .bind(limit)
      .all<Raw>();
    return res.results.map((r) => row<AppStoreVersionRow>(r, appStoreVersionConvert)!);
  }

  // Versions being prepared whose screenshots are unfinished or not yet processed by Apple, least recently changed first.
  async appStoreScreenshotWork(limit = 5): Promise<AppStoreVersionRow[]> {
    const res = await this.d1
      .prepare(
        `SELECT * FROM app_store_versions WHERE stage IN ('draft', 'rejected') AND screenshots_json IS NOT NULL
         AND (json_extract(screenshots_json, '$.checked') = 0 OR EXISTS (SELECT 1 FROM json_each(screenshots_json, '$.items') WHERE json_extract(value, '$.done') = 0))
         ORDER BY updated_at LIMIT ?`,
      )
      .bind(limit)
      .all<Raw>();
    return res.results.map((r) => row<AppStoreVersionRow>(r, appStoreVersionConvert)!);
  }

  // The platforms whose app is on the App Store, with Apple's id for the app.
  async liveAppStore(appId: string): Promise<{ platform: ApplePlatform; appleAppId: string }[]> {
    const res = await this.d1.prepare("SELECT platform, apple_app_id FROM app_store_versions WHERE app_id = ? AND live_version IS NOT NULL AND apple_app_id IS NOT NULL").bind(appId).all<{ platform: ApplePlatform; apple_app_id: string }>();
    return res.results.map((r) => ({ platform: r.platform, appleAppId: r.apple_app_id }));
  }

  async privacyPolicy(policyId: string): Promise<{ appName: string; policy: DefaultPolicy; updatedAt: string } | null> {
    const r = await this.d1
      .prepare("SELECT a.name AS app_name, s.policy_json, s.updated_at FROM app_store_apps s JOIN apps a ON a.id = s.app_id WHERE s.policy_id = ? AND s.policy_json IS NOT NULL")
      .bind(policyId)
      .first<{ app_name: string; policy_json: string; updated_at: string }>();
    return r ? { appName: r.app_name, policy: JSON.parse(r.policy_json) as DefaultPolicy, updatedAt: r.updated_at } : null;
  }

  // Apple Pay

  async applePayApp(appId: string): Promise<ApplePayAppRow | null> {
    return row<ApplePayAppRow>(await this.d1.prepare("SELECT * FROM apple_pay_apps WHERE app_id = ?").bind(appId).first(), applePayAppConvert);
  }

  async putApplePayApp(a: ApplePayAppRow): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO apple_pay_apps (app_id, merchant_id, merchant_identifier, merchant_name, app_ids_json, capability_at, ticked_at, profiles_at, errors_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(app_id) DO UPDATE SET merchant_id = excluded.merchant_id, merchant_identifier = excluded.merchant_identifier, merchant_name = excluded.merchant_name, app_ids_json = excluded.app_ids_json,
         capability_at = excluded.capability_at, ticked_at = excluded.ticked_at, profiles_at = excluded.profiles_at, errors_json = excluded.errors_json, updated_at = excluded.updated_at`,
      )
      .bind(a.appId, a.merchantId, a.merchantIdentifier, a.merchantName, JSON.stringify(a.appIds), a.capabilityAt, a.tickedAt, a.profilesAt, JSON.stringify(a.errors), a.updatedAt)
      .run();
  }

  // One merchant's certificates for an app, newest first.
  async applePayCertificates(appId: string, merchantId: string): Promise<ApplePayCertificateRow[]> {
    const res = await this.d1.prepare("SELECT * FROM apple_pay_certificates WHERE app_id = ? AND merchant_id = ? ORDER BY created_at DESC, rowid DESC").bind(appId, merchantId).all<Raw>();
    return res.results.map((r) => row<ApplePayCertificateRow>(r, applePayCertificateConvert)!);
  }

  async applePayCertificate(appId: string, certificateId: string): Promise<ApplePayCertificateRow | null> {
    return row<ApplePayCertificateRow>(await this.d1.prepare("SELECT * FROM apple_pay_certificates WHERE app_id = ? AND certificate_id = ?").bind(appId, certificateId).first(), applePayCertificateConvert);
  }

  // Apple's answer for each of a merchant's certificates; one Apple no longer lists is not in use.
  async setApplePayActivated(appId: string, merchantId: string, apple: { id: string; activated: boolean | null }[]): Promise<void> {
    const stored = await this.applePayCertificates(appId, merchantId);
    if (stored.length === 0) return;
    await this.d1.batch(stored.map((c) => {
      const found = apple.find((a) => a.id === c.certificateId);
      const activated = found ? found.activated : false;
      return this.d1.prepare("UPDATE apple_pay_certificates SET activated = ? WHERE app_id = ? AND certificate_id = ?").bind(activated === null ? null : activated ? 1 : 0, appId, c.certificateId);
    }));
  }

  async insertApplePayCertificate(c: ApplePayCertificateRow): Promise<void> {
    await this.d1
      .prepare("INSERT INTO apple_pay_certificates (certificate_id, app_id, merchant_id, name, serial_number, certificate_base64, expiration_date, activated, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(c.certificateId, c.appId, c.merchantId, c.name, c.serialNumber, c.certificateBase64, c.expirationDate, c.activated === null ? null : c.activated ? 1 : 0, c.createdAt)
      .run();
  }

  // Google Play

  async googlePlayApp(appId: string): Promise<GooglePlayAppRow | null> {
    return row<GooglePlayAppRow>(await this.d1.prepare("SELECT * FROM google_play_apps WHERE app_id = ?").bind(appId).first(), googlePlayAppConvert);
  }

  async putGooglePlayApp(a: GooglePlayAppRow): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO google_play_apps (app_id, found_package, found_at, content_confirmed_at, listing_json, listing_synced_at, policy_url, graphics_json, testing_link, first_closed_at, errors_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(app_id) DO UPDATE SET found_package = excluded.found_package, found_at = excluded.found_at, content_confirmed_at = excluded.content_confirmed_at, listing_json = excluded.listing_json,
         listing_synced_at = excluded.listing_synced_at, policy_url = excluded.policy_url, graphics_json = excluded.graphics_json, testing_link = excluded.testing_link, first_closed_at = excluded.first_closed_at,
         errors_json = excluded.errors_json, updated_at = excluded.updated_at`,
      )
      .bind(a.appId, a.foundPackage, a.foundAt, a.contentConfirmedAt, a.listing ? JSON.stringify(a.listing) : null, a.listingSyncedAt, a.policyUrl, a.graphics ? JSON.stringify(a.graphics) : null, a.testingLink ? 1 : 0, a.firstClosedAt, JSON.stringify(a.errors), a.updatedAt)
      .run();
  }

  // Apps whose graphics are in an open edit that is not committed yet, least recently changed first.
  async googlePlayGraphicsWork(limit = 3): Promise<GooglePlayAppRow[]> {
    const res = await this.d1.prepare("SELECT * FROM google_play_apps WHERE graphics_json IS NOT NULL AND json_extract(graphics_json, '$.committed') = 0 AND json_array_length(graphics_json, '$.missing') = 0 ORDER BY updated_at LIMIT ?").bind(limit).all<Raw>();
    return res.results.map((r) => row<GooglePlayAppRow>(r, googlePlayAppConvert)!);
  }

  async insertGooglePlayRelease(r: Omit<GooglePlayReleaseRow, "id">): Promise<number> {
    const res = await this.d1
      .prepare("INSERT INTO google_play_releases (app_id, track, version, version_code, bundle_url, status, user_fraction, stage, google_state, message, committed_at, checked_at, live_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(r.appId, r.track, r.version, r.versionCode, r.bundleUrl, r.status, r.userFraction, r.stage, r.googleState, r.message, r.committedAt, r.checkedAt, r.liveAt, r.updatedAt)
      .run();
    return Number(res.meta.last_row_id);
  }

  async updateGooglePlayRelease(r: GooglePlayReleaseRow): Promise<void> {
    await this.d1
      .prepare("UPDATE google_play_releases SET stage = ?, google_state = ?, message = ?, checked_at = ?, live_at = ?, updated_at = ? WHERE id = ?")
      .bind(r.stage, r.googleState, r.message, r.checkedAt, r.liveAt, r.updatedAt, r.id)
      .run();
  }

  async googlePlayReleases(appId: string, limit = 6): Promise<GooglePlayReleaseRow[]> {
    const res = await this.d1.prepare("SELECT * FROM google_play_releases WHERE app_id = ? ORDER BY id DESC LIMIT ?").bind(appId, limit).all<Raw>();
    return res.results.map((r) => row<GooglePlayReleaseRow>(r)!);
  }

  // Releases Google has not finished with, least recently checked first.
  async followedGooglePlayReleases(limit = 6): Promise<GooglePlayReleaseRow[]> {
    const res = await this.d1.prepare("SELECT * FROM google_play_releases WHERE stage IN ('sent', 'not-sent', 'in-review', 'approved', 'draft') ORDER BY checked_at LIMIT ?").bind(limit).all<Raw>();
    return res.results.map((r) => row<GooglePlayReleaseRow>(r)!);
  }

  // Whether a release is live in production, and on an open or closed test the developer chose to offer.
  async googlePlayLive(appId: string): Promise<{ production: boolean; testing: boolean }> {
    const r = await this.d1
      .prepare(`SELECT MAX(CASE WHEN r.track = 'production' AND r.live_at IS NOT NULL THEN 1 ELSE 0 END) AS production,
         MAX(CASE WHEN r.track IN ('alpha', 'beta') AND r.stage = 'live' AND g.testing_link = 1 THEN 1 ELSE 0 END) AS testing
         FROM google_play_releases r LEFT JOIN google_play_apps g ON g.app_id = r.app_id WHERE r.app_id = ?`)
      .bind(appId)
      .first<{ production: number | null; testing: number | null }>();
    return { production: r?.production === 1, testing: r?.testing === 1 };
  }

  async insertGooglePlayApk(appId: string, versionCode: number, version: string, at: string): Promise<void> {
    await this.d1.prepare("INSERT INTO google_play_apks (app_id, version_code, version, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(appId, versionCode, version, at).run();
  }

  async updateGooglePlayApk(a: GooglePlayApkRow): Promise<void> {
    await this.d1
      .prepare("UPDATE google_play_apks SET download_id = ?, certificate_sha256 = ?, error = ?, found_at = ?, checked_at = ? WHERE app_id = ? AND version_code = ?")
      .bind(a.downloadId, a.certificateSha256, a.error, a.foundAt, a.checkedAt, a.appId, a.versionCode)
      .run();
  }

  async googlePlayApk(appId: string, versionCode: number): Promise<GooglePlayApkRow | null> {
    return row<GooglePlayApkRow>(await this.d1.prepare("SELECT * FROM google_play_apks WHERE app_id = ? AND version_code = ?").bind(appId, versionCode).first());
  }

  // The newest version Google has generated the APK of, and the newest version ourapps released.
  async googlePlayApks(appId: string): Promise<{ offered: GooglePlayApkRow | null; newest: GooglePlayApkRow | null }> {
    const [offered, newest] = await this.d1.batch<Raw>([
      this.d1.prepare("SELECT * FROM google_play_apks WHERE app_id = ? AND download_id IS NOT NULL ORDER BY version_code DESC LIMIT 1").bind(appId),
      this.d1.prepare("SELECT * FROM google_play_apks WHERE app_id = ? ORDER BY version_code DESC LIMIT 1").bind(appId),
    ]);
    return { offered: row<GooglePlayApkRow>(offered.results[0] ?? null), newest: row<GooglePlayApkRow>(newest.results[0] ?? null) };
  }

  // Versions whose APK Google has not generated yet, least recently checked first.
  async googlePlayApksToFind(limit: number): Promise<GooglePlayApkRow[]> {
    const res = await this.d1.prepare("SELECT * FROM google_play_apks WHERE download_id IS NULL ORDER BY checked_at LIMIT ?").bind(limit).all<Raw>();
    return res.results.map((r) => row<GooglePlayApkRow>(r)!);
  }

  // Android version codes

  async versionCodeState(appId: string): Promise<{ counter: number; playMaximum: number | null; playCheckedAt: string | null }> {
    const r = await this.d1.prepare("SELECT counter, play_maximum, play_checked_at FROM android_version_codes WHERE app_id = ?").bind(appId).first<{ counter: number; play_maximum: number | null; play_checked_at: string | null }>();
    return { counter: r?.counter ?? 0, playMaximum: r?.play_maximum ?? null, playCheckedAt: r?.play_checked_at ?? null };
  }

  async setPlayMaximum(appId: string, maximum: number, at: string): Promise<void> {
    await this.d1
      .prepare("INSERT INTO android_version_codes (app_id, counter, play_maximum, play_checked_at) VALUES (?, 0, ?, ?) ON CONFLICT(app_id) DO UPDATE SET play_maximum = excluded.play_maximum, play_checked_at = excluded.play_checked_at")
      .bind(appId, maximum, at)
      .run();
  }

  // One statement, so concurrent reservations each get their own code: one above the last given and above floor.
  async reserveVersionCode(appId: string, floor: number): Promise<number | null> {
    if (floor >= MAX_VERSION_CODE) return null;
    const reserved = await this.d1
      .prepare("INSERT INTO android_version_codes (app_id, counter) VALUES (?, ?) ON CONFLICT(app_id) DO UPDATE SET counter = MAX(android_version_codes.counter + 1, excluded.counter) WHERE android_version_codes.counter < ? RETURNING counter")
      .bind(appId, floor + 1, MAX_VERSION_CODE)
      .first<{ counter: number }>();
    return reserved && Number.isSafeInteger(reserved.counter) ? reserved.counter : null;
  }

  async versionCodeRun(appId: string, repo: string, run: BuildRunMetadata): Promise<number | null> {
    const r = await this.d1.prepare("SELECT version_code FROM android_version_code_runs WHERE app_id = ? AND github_repo = ? AND run_id = ? AND run_attempt = ?").bind(appId, repo.toLowerCase(), run.runId, run.runAttempt).first<{ version_code: number }>();
    return r?.version_code ?? null;
  }

  // The first code saved for a run attempt wins; a concurrent retry of the same attempt reads it back.
  async associateVersionCodeRun(appId: string, run: VerifiedBuildRun, versionCode: number, version: string | null, at: string): Promise<number> {
    await this.d1
      .prepare("INSERT INTO android_version_code_runs (app_id, github_repo, run_id, run_attempt, version_code, version, run_created_at, run_started_at, reserved_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(appId, run.repo.toLowerCase(), run.runId, run.runAttempt, versionCode, version, run.createdAt, run.startedAt, at)
      .run();
    const saved = await this.versionCodeRun(appId, run.repo, run);
    if (saved === null) throw new Error("Version code run association was not saved.");
    return saved;
  }

  // Signing certificate

  async signingCertificate(developerId: string, installer = false): Promise<SigningCertificateRow | null> {
    return row<SigningCertificateRow>(await this.d1.prepare(`SELECT * FROM ${installer ? "installer_certificates" : "signing_certificates"} WHERE developer_id = ?`).bind(developerId).first());
  }

  async putSigningCertificate(c: SigningCertificateRow, installer = false): Promise<void> {
    await this.d1
      .prepare(
        `INSERT INTO ${installer ? "installer_certificates" : "signing_certificates"} (developer_id, certificate_id, name, serial_number, certificate_base64, expiration_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(developer_id) DO UPDATE SET certificate_id = excluded.certificate_id, name = excluded.name, serial_number = excluded.serial_number,
         certificate_base64 = excluded.certificate_base64, expiration_date = excluded.expiration_date, created_at = excluded.created_at`,
      )
      .bind(c.developerId, c.certificateId, c.name, c.serialNumber, c.certificateBase64, c.expirationDate, c.createdAt)
      .run();
  }
}
