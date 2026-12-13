import type { DesktopPackage } from "@my/store-shared";
import type { Release } from "./api.js";
import { html, type Raw } from "./html.js";

export const APPLE_TESTING_DOCS = "https://testflight.apple.com/";

export function iosOnMacPanel(release: Release, matching: boolean): Raw {
  const invite = release.apple?.iosOnMac;
  if (!invite) return html``;
  return html`<div class="install-card"><h3>iPhone/iPad compatibility version for Apple-silicon Macs</h3><p class="small">Version ${invite.version} through TestFlight. Requires a Mac with Apple silicon; this is the iPhone/iPad app running on Mac, not a dedicated Mac build.</p><p class="small">Install TestFlight on the Mac, then open this invitation and choose Accept and Install. TestFlight handles updates.</p>${matching ? html`<a class="btn" href="${invite.testflightUrl}">Open iPhone/iPad invitation for Apple-silicon Mac</a>` : html`<p class="muted small">Open this page on a Mac with Apple silicon to install this compatibility version.</p>`}</div>`;
}

export function desktopAvailability(release: Release, platform: "macos" | "windows"): Raw {
  const target = release.install[platform];
  if (target) return html``;
  if (platform === "macos" && release.apple?.iosOnMac) return iosOnMacPanel(release, true);
  const name = platform === "macos" ? "Mac" : "Windows";
  return html`<div class="install-card"><h3>${name} app unavailable</h3><p class="muted small">${platform === "macos" ? "No Mac installer or ready Mac TestFlight build is published for this app." : "No Windows installer is published for this app."}${release.install.pwa ? " You can use the web version below." : ""}</p></div>`;
}

export function readyInvitation(release: Release, platform: "macos" | "tvos"): { version: string; testflightUrl: string } | null {
  return release.apple?.[platform] ?? null;
}

// The App Store page for the platform, once a version is on the store.
function storeLink(release: Release, platform: "macos" | "tvos", matching: boolean): Raw {
  const url = release.appStore?.[platform];
  if (!url) return html``;
  if (platform === "tvos") return html`<h3 class="mt">Apple TV App Store</h3><p class="small">The Apple TV app is on the App Store and updates by itself. <a href="${url}">Its App Store page</a>.</p>`;
  return html`<h3 class="mt">Mac App Store</h3><p class="small">The Mac app is on the App Store and updates by itself.</p>${matching ? html`<a class="btn" href="${url}">Get it on the App Store</a>` : html`<p class="small muted">Open this page on a Mac to get it from the App Store.</p>`}`;
}

export function packageLabel(pkg: DesktopPackage, platform: "macos" | "windows"): string {
  const names = pkg.architectures.map(a => a === "arm64" ? (platform === "macos" ? "Apple silicon" : "Arm 64-bit") : (platform === "macos" ? "Intel" : "Intel / AMD 64-bit"));
  return `${names.join(" and ")} · ${platform === "macos" ? "macOS" : "Windows"} ${pkg.minOsVersion} or later`;
}

export function desktopPanel(release: Release, platform: "macos" | "windows", matching: boolean, testing = true): Raw {
  const target = release.install[platform];
  const mac = platform === "macos";
  const invite = mac ? readyInvitation(release, "macos") : null;
  const packages = target?.packages ?? [];
  return html`<div class="install-card"><h3>${mac ? "Mac" : "Windows"}</h3>
    ${packages.length ? html`<p class="muted small">Direct download version ${release.version}. Choose the package for your computer. ${mac ? "Find your chip in Apple menu, About This Mac." : "Find your system type in Settings, System, About."}</p>
    ${packages.map(pkg => html`<div class="card mt-s"><b>${packageLabel(pkg, platform)}</b><p class="small">${pkg.signing === "signed" ? "Signed" : mac ? "Unsigned" : "Unsigned · test download"}${mac ? ` · ${pkg.notarization === "notarized" ? "Notarized" : "Not notarized"}` : ""}</p>${matching ? html`<a class="btn" href="${pkg.url}">Download .${pkg.format}</a>` : html`<p class="small muted">Open this page on ${mac ? "a Mac" : "Windows"} to download.</p>`}</div>`)}
    ${mac ? html`<p class="small mt">Open the downloaded .dmg, then drag the app to Applications. To update, quit the app and replace it in Applications with the new version. To uninstall, move the app from Applications to the Trash.</p>` : html`<p class="small mt">Run the downloaded .exe installer and follow its instructions. To update, quit the app and run the new installer. To uninstall, use Settings, Apps, Installed apps, Uninstall.</p>`}
    <p class="small muted">${mac ? "macOS" : "Windows"} security checks and your organisation's policy apply to installed apps. An unsigned app may be blocked${mac ? "." : ", including by Windows Application Control."} Signing does not remove those checks.</p>` : html`<p class="muted">No direct package available.</p>`}
    ${mac ? storeLink(release, "macos", matching) : ""}
    ${mac && testing ? html`<h3 class="mt">Mac TestFlight</h3>${invite ? html`<p class="small">TestFlight version ${invite.version}${target && "testflight" in target && target.testflight ? ` · macOS ${target.testflight.minOsVersion} or later · ${target.testflight.architectures.map(a => a === "arm64" ? "Apple silicon" : "Intel").join(" and ")}` : ""}.</p><p class="small">Install TestFlight on your Mac, open the invitation on that Mac, then choose Accept and Install.</p>${matching ? html`<a class="btn" href="${invite.testflightUrl}">Open Mac invitation</a>` : html`<p class="small muted">Open this page on a Mac to accept its invitation.</p>`}<p class="small"><a href="${APPLE_TESTING_DOCS}">Apple's TestFlight instructions</a></p>` : html`<p class="muted">Mac TestFlight invitation unavailable.</p>`}${iosOnMacPanel(release, matching)}` : ""}
  </div>`;
}

export function televisionSetupLink(release: Release | null, onIos: boolean, blocked = false): Raw {
  if (!onIos || blocked || !release?.install.tvos || !readyInvitation(release, "tvos")) return html``;
  return html`<a class="btn secondary" href="#apple-tv-setup">Set up Apple TV</a>`;
}

export function televisionPanel(release: Release, pageUrl: string, onIos = false): Raw {
  if (!release.install.tvos) return html``;
  const invite = readyInvitation(release, "tvos");
  return html`<div class="install-card" id="apple-tv-setup"><h3>Apple TV TestFlight</h3>
    <p class="small">App minimum: tvOS ${release.install.tvos.minOsVersion} or later. Current TestFlight requires tvOS 18 or later.</p>
    ${invite ? html`<p class="small">TestFlight version ${invite.version}.</p>${onIos ? html`<ol class="steps small"><li>Install TestFlight on this iPhone or iPad and on Apple TV. Use the same Apple Account for the App Store on both devices.</li><li>Open the Apple TV invitation below and tap Accept on this iPhone or iPad.</li><li>Open TestFlight on Apple TV and install the app using the remote.</li></ol>` : html`<ol class="steps small"><li>Install TestFlight on your iPhone or iPad and Apple TV. Sign in to the same App Store account on both.</li><li>Open <a href="${pageUrl}">this install page</a> on the iPhone or iPad, open the Apple TV invitation below, then tap Accept.</li><li>Open TestFlight on Apple TV and install the app using the remote.</li></ol>`}<a class="btn" href="${invite.testflightUrl}">${onIos ? "Accept Apple TV invitation" : "Open Apple TV invitation on iPhone or iPad"}</a>` : html`<p class="muted">Apple TV testing availability is unconfirmed.</p>`}
    <p class="small"><a href="${APPLE_TESTING_DOCS}">Apple's TestFlight instructions and system requirements</a></p>${storeLink(release, "tvos", false)}</div>`;
}
