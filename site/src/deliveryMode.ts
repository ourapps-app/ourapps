import { html, type Raw } from "./html.js";

export function deliveryModeUpdate(mode: "testing" | "stores" | undefined, selected: unknown): Record<string, unknown> {
  return selected === (mode ?? "testing") ? {} : { deliveryMode: selected };
}

export function deliveryModeField(mode: "testing" | "stores" = "testing"): Raw {
  return html`<div class="form-section">
    <div class="about"><h3>Share-link delivery</h3><p>Keep the same share links during testing and public store delivery. Store delivery ends testing instructions on these pages; it does not publish an app or change existing installations.</p></div>
    <div class="field"><label for="delivery-mode">Delivery</label><select id="delivery-mode" name="deliveryMode">
      <option value="testing" ${mode === "testing" ? "selected" : ""}>Testing and other versions</option>
      <option value="stores" ${mode === "stores" ? "selected" : ""}>Finished store delivery</option>
    </select><div class="hint">A compatible device opens its verified public store listing when only store versions are offered. Mixed versions, uncertain support and unavailable listings keep the page. Store availability depends on the person's account, country and device; a redirect does not guarantee installation.</div></div>
  </div>`;
}
