// Security-relevant events per developer; never contains secret values.
import { Db } from "./db.js";
import type { Deps, Env } from "./env.js";

export type AuditEvent =
  | "sign-in"
  | "sign-out"
  | "sign-out-everywhere"
  | "credentials-saved"
  | "credentials-removed"
  | "api-key-created"
  | "api-key-revoked"
  | "api-keys-revoked-all"
  | "build-token-rotated"
  | "app-created"
  | "app-deleted"
  | "delivery-mode-changed"
  | "terms-accepted"
  | "signing-set-up"
  | "app-store-details-saved"
  | "app-store-screenshots-uploaded"
  | "app-store-submitted"
  | "app-store-released"
  | "apple-pay-merchant-set"
  | "apple-pay-certificate-created"
  | "apple-pay-certificate-activated"
  | "apple-pay-ticked"
  | "apple-pay-profiles-made"
  | "google-play-checked"
  | "google-play-details-saved"
  | "google-play-graphics-uploaded"
  | "google-play-released";

export async function audit(request: Request | null, env: Env, deps: Deps, developerId: string, event: AuditEvent, detail = ""): Promise<void> {
  const cf = request ? (request as Request & { cf?: { country?: string } }).cf : undefined;
  try {
    await Db.from(env).insertAudit({ developerId, event, detail: detail.slice(0, 200), country: cf?.country ?? null, createdAt: deps.now().toISOString() });
  } catch (err) {
    console.error(`audit write failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
