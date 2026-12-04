import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { signFactoryRequest } from "@/lib/factory-auth"
import { factorySecretFor, newFactoryKeyId } from "@/lib/factory-keys"
import { verifyBottle } from "@/lib/verify"
import { verifyCap } from "@/lib/verify-cap"
import { bottleToApi, capToApi } from "@/lib/api-keys"
import { TEST_DB, makeBottle, makeManufacturer, resetDatabase } from "./setup"

// In-memory stand-in for Upstash, so the nonce check runs without Redis.
const seen = new Set<string>()
vi.mock("@/lib/ratelimit", () => ({
  redis: {
    set: async (key: string, _v: unknown, opts: { nx?: boolean }) => {
      if (opts?.nx && seen.has(key)) return null
      seen.add(key)
      return "OK"
    },
  },
}))

const SHARED_SECRET = "factory-test-secret"
const MASTER = "test-factory-key-master-secret-0123456789"

let nonceCounter = 0
const freshNonce = () => `nonce-${String(++nonceCounter).padStart(16, "0")}`

function request(
  body: object,
  opts: { nonce?: string; timestamp?: number; keyId?: string; secret?: string } = {}
) {
  const raw = JSON.stringify(body)
  const nonce = opts.nonce ?? freshNonce()
  const timestamp = String(opts.timestamp ?? Math.floor(Date.now() / 1000))
  const secret = opts.secret ?? (opts.keyId ? factorySecretFor(opts.keyId, MASTER)! : SHARED_SECRET)
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-factory-timestamp": timestamp,
    "x-factory-nonce": nonce,
    "x-factory-token": signFactoryRequest(secret, timestamp, nonce, raw),
  }
  if (opts.keyId) headers["x-factory-key"] = opts.keyId
  return new NextRequest("http://localhost/api/factory/pairing", { method: "POST", body: raw, headers })
}

async function makeKey(manufacturerId: string, revoked = false) {
  const keyId = newFactoryKeyId()
  await prisma.factoryKey.create({
    data: { manufacturerId, name: "Line 1", keyId, revokedAt: revoked ? new Date() : null },
  })
  return keyId
}

// A "linked on the production line" batch: bottles and caps generated
// separately, caps carrying the batch id and no bottle.
async function makeUnpairedBatch(manufacturerId: string, tag: string, units = 2) {
  const product = await prisma.product.create({
    data: { manufacturerId, name: `Malt ${tag}`, category: "Test", authMode: "PAIRED" },
  })
  const batch = await prisma.batch.create({
    data: { manufacturerId, productId: product.id, bottleCount: units, batchCode: `U-${tag}`, generationMode: "UNPAIRED" },
  })
  const bottles = []
  const caps = []
  for (let i = 0; i < units; i++) {
    bottles.push(
      await prisma.bottle.create({
        data: { serialId: `${tag}B${i}`, batchId: batch.id, manufacturerId, hmacSig: "test" },
      })
    )
    caps.push(
      await prisma.cap.create({
        data: { batchId: batch.id, topCode: `${tag}T${i}`, hiddenSerialId: `${tag}HIDDEN${i}`, hiddenHmacSig: "test" },
      })
    )
  }
  return { batch, bottles, caps }
}

describe.skipIf(!TEST_DB)("factory pairing (database)", () => {
  beforeEach(async () => {
    await resetDatabase()
    seen.clear()
    process.env.FACTORY_SECRET = SHARED_SECRET
    process.env.FACTORY_KEY_SECRET = MASTER
    process.env.FACTORY_ALLOW_SHARED_SECRET = "true"
    process.env.QR_SECRET = process.env.QR_SECRET ?? "qr-test-secret"
  })
  afterAll(async () => {
    delete process.env.FACTORY_ALLOW_SHARED_SECRET
    await prisma.$disconnect()
  })

  it("records a signed pairing once and refuses the same request sent again", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer } = await makeManufacturer()
    await makeBottle(manufacturer.id, { authMode: "PAIRED", serialId: "LINE1" })
    const body = {
      bottleSerialId: "LINE1",
      topCapCode: "TOP001",
      hiddenSerialId: "HIDDENLINE100001",
      manufacturerId: manufacturer.id,
    }

    const first = await POST(request(body, { nonce: "nonce-aaaaaaaaaaaaaaaa" }))
    expect(first.status).toBe(200)

    const replay = await POST(request(body, { nonce: "nonce-aaaaaaaaaaaaaaaa" }))
    expect(replay.status).toBe(401)
    expect((await replay.json()).code).toBe("REPLAYED")
  })

  it("refuses an old request before touching the database", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const res = await POST(request({ bottleSerialId: "X", manufacturerId: "m" }, { timestamp: 1_000_000 }))
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe("STALE")
  })

  // T-01: caps generated with an UNPAIRED batch used to be refused as cloned.
  it("links a cap code generated with the batch, without any clone alert", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer } = await makeManufacturer()
    const keyId = await makeKey(manufacturer.id)
    const { bottles, caps } = await makeUnpairedBatch(manufacturer.id, "PRE")

    const res = await POST(
      request({ bottleSerialId: bottles[0].serialId, hiddenSerialId: caps[0].hiddenSerialId, topCapCode: caps[0].topCode }, { keyId })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.event).toBe("PAIRING_RECORDED")
    expect(json.linked).toBe("existing_cap")

    const cap = await prisma.cap.findUniqueOrThrow({ where: { id: caps[0].id } })
    expect(cap.bottleId).toBe(bottles[0].id)
    expect(await prisma.alertLog.count()).toBe(0)
    expect((await prisma.factoryKey.findUniqueOrThrow({ where: { keyId } })).lastUsedAt).not.toBeNull()

    // A retry of the same pairing (new nonce) is accepted as already recorded.
    const retry = await POST(request({ bottleSerialId: bottles[0].serialId, hiddenSerialId: caps[0].hiddenSerialId }, { keyId }))
    expect(retry.status).toBe(200)
    expect((await retry.json()).event).toBe("ALREADY_RECORDED")
    expect(await prisma.alertLog.count()).toBe(0)
  })

  it("then lets a shopper complete the two-code check on the linked unit", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer } = await makeManufacturer()
    const keyId = await makeKey(manufacturer.id)
    const { bottles, caps } = await makeUnpairedBatch(manufacturer.id, "SHOP")
    await POST(request({ bottleSerialId: bottles[0].serialId, hiddenSerialId: caps[0].hiddenSerialId }, { keyId }))

    expect((await verifyBottle({ serialId: bottles[0].serialId })).status).toBe("PROMPT_CAP")
    const cap = await verifyCap({ hiddenSerialId: caps[0].hiddenSerialId, bottleSerialIds: [bottles[0].serialId] })
    expect(cap.status).toBe("GENUINE")
  })

  it("refuses a cap from another batch, a wrong top code and a cap already linked", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer } = await makeManufacturer()
    const keyId = await makeKey(manufacturer.id)
    const a = await makeUnpairedBatch(manufacturer.id, "AAA")
    const b = await makeUnpairedBatch(manufacturer.id, "BBB")

    const wrongBatch = await POST(request({ bottleSerialId: a.bottles[0].serialId, hiddenSerialId: b.caps[0].hiddenSerialId }, { keyId }))
    expect(wrongBatch.status).toBe(409)
    expect((await wrongBatch.json()).code).toBe("CAP_WRONG_BATCH")

    const wrongTop = await POST(
      request({ bottleSerialId: a.bottles[0].serialId, hiddenSerialId: a.caps[0].hiddenSerialId, topCapCode: "NOPE01" }, { keyId })
    )
    expect(wrongTop.status).toBe(409)
    expect((await wrongTop.json()).code).toBe("TOP_CODE_MISMATCH")

    expect((await POST(request({ bottleSerialId: a.bottles[0].serialId, hiddenSerialId: a.caps[0].hiddenSerialId }, { keyId }))).status).toBe(200)
    const reused = await POST(request({ bottleSerialId: a.bottles[1].serialId, hiddenSerialId: a.caps[0].hiddenSerialId }, { keyId }))
    expect(reused.status).toBe(409)
    expect((await reused.json()).code).toBe("DUPLICATE_CAP_IDENTITY")

    // Nothing was linked by the refused requests.
    expect((await prisma.cap.findUniqueOrThrow({ where: { id: b.caps[0].id } })).bottleId).toBeNull()
    expect(await prisma.cap.count({ where: { bottleId: a.bottles[1].id } })).toBe(0)
  })

  // T-03: the company comes from the key, and another company's bottles are
  // treated as unknown.
  it("never lets one company's key link or alert on another company's bottles", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer: mine } = await makeManufacturer()
    const { manufacturer: theirs } = await makeManufacturer()
    const myKey = await makeKey(mine.id)
    const their = await makeUnpairedBatch(theirs.id, "THEIRS")

    const res = await POST(
      request({ bottleSerialId: their.bottles[0].serialId, hiddenSerialId: their.caps[0].hiddenSerialId }, { keyId: myKey })
    )
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe("BOTTLE_NOT_FOUND")
    expect((await prisma.cap.findUniqueOrThrow({ where: { id: their.caps[0].id } })).bottleId).toBeNull()
    expect(await prisma.alertLog.count({ where: { manufacturerId: theirs.id } })).toBe(0)

    // Naming the other company in the body is refused outright.
    const spoof = await POST(
      request(
        { bottleSerialId: their.bottles[0].serialId, hiddenSerialId: their.caps[0].hiddenSerialId, manufacturerId: theirs.id },
        { keyId: myKey }
      )
    )
    expect(spoof.status).toBe(403)
    expect((await spoof.json()).code).toBe("WRONG_MANUFACTURER")
  })

  it("checks ownership on the old shared secret too, and refuses it unless allowed", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer: mine } = await makeManufacturer()
    const { manufacturer: theirs } = await makeManufacturer()
    const their = await makeUnpairedBatch(theirs.id, "SHARED")
    const body = { bottleSerialId: their.bottles[0].serialId, hiddenSerialId: their.caps[0].hiddenSerialId, manufacturerId: mine.id }

    const res = await POST(request(body))
    expect(res.status).toBe(404)
    expect((await prisma.cap.findUniqueOrThrow({ where: { id: their.caps[0].id } })).bottleId).toBeNull()

    process.env.FACTORY_ALLOW_SHARED_SECRET = "false"
    const off = await POST(request(body))
    expect(off.status).toBe(401)
    expect((await off.json()).code).toBe("KEY_REQUIRED")
  })

  it("refuses revoked keys, unknown keys and a key signed with the wrong secret", async () => {
    const { POST } = await import("@/app/api/factory/pairing/route")
    const { manufacturer } = await makeManufacturer()
    const revoked = await makeKey(manufacturer.id, true)
    const live = await makeKey(manufacturer.id)
    const body = { bottleSerialId: "X1", hiddenSerialId: "Y1" }

    expect((await (await POST(request(body, { keyId: revoked }))).json()).code).toBe("BAD_KEY")
    expect((await (await POST(request(body, { keyId: newFactoryKeyId() }))).json()).code).toBe("BAD_KEY")
    expect((await (await POST(request(body, { keyId: live, secret: SHARED_SECRET }))).json()).code).toBe("BAD_SIGNATURE")
  })

  // T-02: an unlinked genuine unit is "not activated", never "do not use".
  it("tells shoppers an unlinked unit is not activated yet, and alerts the brand once per batch", async () => {
    const { manufacturer } = await makeManufacturer()
    const { batch, bottles, caps } = await makeUnpairedBatch(manufacturer.id, "NA")

    const label = await verifyBottle({ serialId: bottles[0].serialId })
    expect(label.status).toBe("NOT_ACTIVATED")
    expect(bottleToApi(label).status).toBe("not_activated")

    const cap = await verifyCap({ hiddenSerialId: caps[1].hiddenSerialId })
    expect(cap.status).toBe("NOT_ACTIVATED")
    expect(capToApi(cap).check.reason).toBe("not_activated")

    // Nothing was flagged or opened.
    expect((await prisma.bottle.findUniqueOrThrow({ where: { id: bottles[0].id } })).status).toBe("MINT")
    expect((await prisma.cap.findUniqueOrThrow({ where: { id: caps[1].id } })).status).toBe("SEALED")

    const alerts = await prisma.alertLog.findMany({ where: { manufacturerId: manufacturer.id } })
    expect(alerts).toHaveLength(1)
    expect(alerts[0].batchId).toBe(batch.id)
    expect(alerts[0].severity).toBe("SUSPICIOUS")
    expect(alerts[0].affectedCount).toBe(2)
  })
})
