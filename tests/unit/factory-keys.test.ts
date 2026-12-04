import { describe, expect, it } from "vitest"
import { factorySecretFor, isFactoryKeyId, newFactoryKeyId } from "@/lib/factory-keys"

const MASTER = "unit-test-master-secret-0123456789abcdef"

describe("factory keys", () => {
  it("makes well-formed, distinct key ids", () => {
    const a = newFactoryKeyId()
    const b = newFactoryKeyId()
    expect(isFactoryKeyId(a)).toBe(true)
    expect(a).not.toBe(b)
    expect(isFactoryKeyId("vc_fk_short")).toBe(false)
    expect(isFactoryKeyId("vc_sk_" + "a".repeat(24))).toBe(false)
  })

  it("derives the same secret for the same key, and different ones for other keys", () => {
    const id = newFactoryKeyId()
    expect(factorySecretFor(id, MASTER)).toBe(factorySecretFor(id, MASTER))
    expect(factorySecretFor(id, MASTER)).not.toBe(factorySecretFor(newFactoryKeyId(), MASTER))
    expect(factorySecretFor(id, MASTER)).not.toBe(factorySecretFor(id, MASTER + "x"))
    expect(factorySecretFor(id, MASTER)!.startsWith("vc_fs_")).toBe(true)
  })

  it("refuses to make a secret without a long enough master secret", () => {
    expect(factorySecretFor(newFactoryKeyId(), undefined)).toBeNull()
    expect(factorySecretFor(newFactoryKeyId(), "too-short")).toBeNull()
  })
})
