import crypto from "crypto"

// Per-company keys for production line scanners.
//
// Each key has a public id (sent in the X-Factory-Key header) and a secret
// that the scanner uses to sign requests, in the same format as before (see
// lib/factory-auth.ts). The secret is derived from FACTORY_KEY_SECRET and the
// key id, so it is never stored: a copy of the database alone is not enough
// to sign a request, and revoking the key in the database stops it at once.
//
// FACTORY_KEY_SECRET must be a long random value known only to the server.
// It must never be given to a factory. Changing it invalidates every factory
// key, so every scanner would need a new key.

export const FACTORY_KEY_ID_PREFIX = "vc_fk_"
export const FACTORY_SECRET_PREFIX = "vc_fs_"
const KEY_ID_PATTERN = /^vc_fk_[A-Za-z0-9_-]{20,40}$/

export function factoryKeysConfigured(): boolean {
  return (process.env.FACTORY_KEY_SECRET ?? "").length >= 32
}

export function isFactoryKeyId(value: string | null | undefined): value is string {
  return typeof value === "string" && KEY_ID_PATTERN.test(value)
}

export function newFactoryKeyId(): string {
  return FACTORY_KEY_ID_PREFIX + crypto.randomBytes(18).toString("base64url")
}

// The signing secret for a key. Returns null when FACTORY_KEY_SECRET is not
// set (or too short), so no key can work until it is configured.
export function factorySecretFor(keyId: string, masterSecret = process.env.FACTORY_KEY_SECRET): string | null {
  if (!masterSecret || masterSecret.length < 32) return null
  const raw = crypto.createHmac("sha256", masterSecret).update(`factory-key:v1:${keyId}`).digest("base64url")
  return FACTORY_SECRET_PREFIX + raw
}
