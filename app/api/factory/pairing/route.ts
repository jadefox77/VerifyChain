import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { NextRequest } from "next/server"
import crypto from "crypto"
import { z } from "zod"
import { redis } from "@/lib/ratelimit"
import {
  FACTORY_NONCE_TTL_SECONDS,
  checkFactoryRequest,
} from "@/lib/factory-auth"
import { factorySecretFor, isFactoryKeyId } from "@/lib/factory-keys"

// ── Authentication ────────────────────────────────────────────────────────────
// Factory scanners send their company's factory key id in X-Factory-Key and
// sign each request with that key's secret, a timestamp and a one-time nonce
// (see lib/factory-auth.ts for the format and lib/factory-keys.ts for keys). A request
// older than 5 minutes, or with a nonce already used, is refused, so a
// captured request cannot be replayed.

const NONCE_PREFIX = "factory-nonce:"

// Records the nonce. Returns false if it was already used. If Redis cannot
// be reached the request is allowed (the 5 minute window still applies, and
// duplicate pairings are refused by the database anyway), so a Redis outage
// does not stop the production line.
async function claimNonce(nonce: string): Promise<boolean> {
  try {
    const result = await redis.set(`${NONCE_PREFIX}${nonce}`, 1, {
      nx: true,
      ex: FACTORY_NONCE_TTL_SECONDS,
    })
    return result === "OK"
  } catch (error) {
    console.error("[factory/pairing] nonce check failed, allowing the request:", error)
    return true
  }
}

const bodySchema = z.object({
  bottleSerialId: z.string().min(1).max(20),
  topCapCode: z.string().min(1).max(12).optional(),
  hiddenSerialId: z.string().min(1).max(24).optional(),
  // Not needed with a factory key: the company comes from the key. If sent,
  // it must be the key's company.
  manufacturerId: z.string().min(1).max(40).optional(),
  lineId: z.string().max(60).optional(),
  eventType: z.string().max(30).optional(),
})

const AUTH_ERRORS: Record<string, string> = {
  not_configured: "Unauthorized: factory signing is not configured",
  missing_headers: "Unauthorized: X-Factory-Timestamp, X-Factory-Nonce and X-Factory-Token are required",
  bad_nonce: "Unauthorized: X-Factory-Nonce must be 16 to 64 letters, digits, - or _",
  stale: "Unauthorized: request timestamp is more than 5 minutes from server time",
  bad_signature: "Unauthorized: invalid factory token",
  replayed: "Unauthorized: this request was already received",
  bad_key: "Unauthorized: unknown or revoked factory key",
  key_required: "Unauthorized: send X-Factory-Key with your company's factory key",
}

function unauthorized(reason: keyof typeof AUTH_ERRORS) {
  return Response.json({ error: AUTH_ERRORS[reason], code: reason.toUpperCase() }, { status: 401 })
}

type Caller = { manufacturerId: string | null; factoryKeyId: string | null; nonceScope: string }

// Works out who is calling. With X-Factory-Key, the company is the key's
// company. Without it, the old shared FACTORY_SECRET is accepted only while
// FACTORY_ALLOW_SHARED_SECRET=true, and the company then comes from the body
// (checked against the bottle below, so it cannot touch another company).
async function authenticate(req: NextRequest, rawBody: string): Promise<Caller | Response> {
  const keyHeader = req.headers.get("x-factory-key")
  const signed = {
    timestamp: req.headers.get("x-factory-timestamp"),
    nonce: req.headers.get("x-factory-nonce"),
    token: req.headers.get("x-factory-token"),
    rawBody,
    nowSeconds: Math.floor(Date.now() / 1000),
  }

  let caller: Caller
  let check: ReturnType<typeof checkFactoryRequest>

  if (keyHeader !== null) {
    if (!isFactoryKeyId(keyHeader)) return unauthorized("bad_key")
    const secret = factorySecretFor(keyHeader)
    if (!secret) return unauthorized("not_configured")
    const key = await prisma.factoryKey.findUnique({
      where: { keyId: keyHeader },
      select: { id: true, manufacturerId: true, revokedAt: true },
    })
    if (!key || key.revokedAt) return unauthorized("bad_key")
    // Keys never accept the old body-only signature.
    check = checkFactoryRequest({ ...signed, secret, allowLegacy: false })
    caller = { manufacturerId: key.manufacturerId, factoryKeyId: key.id, nonceScope: key.id }
  } else {
    if (process.env.FACTORY_ALLOW_SHARED_SECRET !== "true") return unauthorized("key_required")
    check = checkFactoryRequest({
      ...signed,
      secret: process.env.FACTORY_SECRET,
      allowLegacy: process.env.FACTORY_ALLOW_LEGACY_SIGNATURE === "true",
    })
    caller = { manufacturerId: null, factoryKeyId: null, nonceScope: "shared" }
  }

  if (!check.ok) return unauthorized(check.reason)
  if (check.nonce && !(await claimNonce(`${caller.nonceScope}:${check.nonce}`))) return unauthorized("replayed")
  if (check.legacy) {
    console.warn("[factory/pairing] accepted a request signed the old way, without timestamp and nonce")
  }
  return caller
}

function pairingAlert(
  manufacturerId: string,
  severity: "HIGH_CONCERN" | "CRITICAL",
  message: string,
  detail: Record<string, unknown>,
  confidenceScore: number,
  batchId?: string
) {
  return prisma.alertLog.create({
    data: {
      manufacturerId,
      type: "PRODUCTION_PAIRING_FAIL",
      severity,
      message,
      detail: JSON.stringify(detail),
      confidenceScore,
      batchId: batchId ?? null,
    },
  })
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
}

// ── POST — Automatic scanner submission ───────────────────────────────────────
// Body: { bottleSerialId, hiddenSerialId, topCapCode?, manufacturerId?, lineId? }

export async function POST(req: NextRequest) {
  try {
    // The signature covers the body exactly as sent.
    const rawBody = await req.text()
    const auth = await authenticate(req, rawBody)
    if (auth instanceof Response) return auth

    let json: unknown
    try {
      json = JSON.parse(rawBody)
    } catch {
      return Response.json({ error: "Body must be JSON" }, { status: 400 })
    }
    const parsed = bodySchema.safeParse(json)
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid body", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const {
      bottleSerialId,
      topCapCode,
      hiddenSerialId,
      lineId,
      eventType = "PAIRING",
    } = parsed.data

    if (auth.manufacturerId && parsed.data.manufacturerId && parsed.data.manufacturerId !== auth.manufacturerId) {
      return Response.json(
        { error: "manufacturerId does not match this factory key", code: "WRONG_MANUFACTURER" },
        { status: 403 }
      )
    }
    const manufacturerId = auth.manufacturerId ?? parsed.data.manufacturerId
    if (!manufacturerId) {
      return Response.json({ error: "manufacturerId is required" }, { status: 400 })
    }

    // Verify manufacturer exists
    const manufacturer = await prisma.manufacturer.findUnique({
      where: { id: manufacturerId },
      select: { id: true },
    })

    if (!manufacturer) {
      return Response.json(
        { error: "Manufacturer not found" },
        { status: 404 }
      )
    }

    if (eventType !== "PAIRING" || !hiddenSerialId) {
      return Response.json(
        { error: "Invalid event type or missing cap codes" },
        { status: 400 }
      )
    }

    // Find the bottle. A bottle of another company is treated exactly like an
    // unknown serial, so a scanner cannot learn about or change other
    // companies' products.
    const found = await prisma.bottle.findUnique({
      where: { serialId: bottleSerialId },
      include: { cap: true },
    })
    const bottle = found && found.manufacturerId === manufacturerId ? found : null

    if (!bottle) {
      await pairingAlert(
        manufacturerId,
        "HIGH_CONCERN",
        `Factory scanner submitted unknown bottle serial: ${bottleSerialId}`,
        { lineId, topCapCode, hiddenSerialId },
        1.0
      )
      return Response.json(
        { error: "Bottle serial not found", code: "BOTTLE_NOT_FOUND" },
        { status: 404 }
      )
    }

    const touchKey = () =>
      auth.factoryKeyId
        ? prisma.factoryKey
            .update({ where: { id: auth.factoryKeyId }, data: { lastUsedAt: new Date() } })
            .catch(() => undefined)
        : Promise.resolve(undefined)

    const recorded = (linked: "existing_cap" | "new_cap" | "already_recorded", topCode: string) =>
      Response.json({
        success: true,
        event: linked === "already_recorded" ? "ALREADY_RECORDED" : "PAIRING_RECORDED",
        linked,
        bottleId: bottle.id,
        topCapCode: topCode,
        timestamp: new Date().toISOString(),
      })

    if (bottle.cap) {
      // The same pairing sent again (for example a retry after a network
      // error, signed with a new nonce) is not a problem.
      if (bottle.cap.hiddenSerialId === hiddenSerialId) {
        await touchKey()
        return recorded("already_recorded", bottle.cap.topCode)
      }
      await pairingAlert(
        manufacturerId,
        "HIGH_CONCERN",
        `Duplicate pairing attempt on bottle ${bottleSerialId}, which already has a cap`,
        { lineId, topCapCode, hiddenSerialId },
        0.95,
        bottle.batchId
      )
      return Response.json(
        { error: "Bottle already has a cap paired", code: "DUPLICATE_PAIRING" },
        { status: 409 }
      )
    }

    const existing = await prisma.cap.findUnique({ where: { hiddenSerialId } })

    if (existing) {
      // A cap code generated with the batch ("linked on the production line"
      // batches print these in advance). Link it if it is still unlinked,
      // belongs to this bottle's batch and has not been used.
      if (existing.bottleId !== null) {
        await pairingAlert(
          manufacturerId,
          "CRITICAL",
          "A cap code already linked to another bottle was read on the production line. The cap may be cloned.",
          { topCapCode, hiddenSerialId, lineId },
          0.98,
          bottle.batchId
        )
        return Response.json(
          { error: "Cap identity already exists. The cap may be cloned.", code: "DUPLICATE_CAP_IDENTITY" },
          { status: 409 }
        )
      }
      if (existing.batchId !== bottle.batchId) {
        await pairingAlert(
          manufacturerId,
          "HIGH_CONCERN",
          `Cap code from a different batch read with bottle ${bottleSerialId}. Check that the right caps are loaded on the line.`,
          { topCapCode, hiddenSerialId, lineId },
          0.9,
          bottle.batchId
        )
        return Response.json(
          { error: "This cap code belongs to a different batch", code: "CAP_WRONG_BATCH" },
          { status: 409 }
        )
      }
      if (topCapCode && topCapCode !== existing.topCode) {
        await pairingAlert(
          manufacturerId,
          "HIGH_CONCERN",
          `Top cap code read on the line does not match the hidden cap code for bottle ${bottleSerialId}.`,
          { topCapCode, hiddenSerialId, lineId },
          0.9,
          bottle.batchId
        )
        return Response.json(
          { error: "topCapCode does not match this hidden cap code", code: "TOP_CODE_MISMATCH" },
          { status: 409 }
        )
      }
      if (existing.status !== "SEALED") {
        return Response.json(
          { error: "This cap code has already been used or flagged", code: "CAP_NOT_SEALED" },
          { status: 409 }
        )
      }

      try {
        const linked = await prisma.cap.updateMany({
          where: { id: existing.id, bottleId: null, status: "SEALED" },
          data: { bottleId: bottle.id },
        })
        if (linked.count === 0) {
          // Another request linked this cap a moment ago.
          return Response.json(
            { error: "Cap identity already exists. The cap may be cloned.", code: "DUPLICATE_CAP_IDENTITY" },
            { status: 409 }
          )
        }
      } catch (err) {
        // Another request gave this bottle a different cap a moment ago.
        if (isUniqueViolation(err)) {
          return Response.json({ error: "Bottle already has a cap paired", code: "DUPLICATE_PAIRING" }, { status: 409 })
        }
        throw err
      }

      await touchKey()
      return recorded("existing_cap", existing.topCode)
    }

    // A cap code that was not generated by VerifyChain in advance, read off
    // the line. Both codes are needed to record it.
    if (!topCapCode) {
      return Response.json(
        { error: "topCapCode is required for a cap code that was not generated with the batch", code: "TOP_CODE_REQUIRED" },
        { status: 400 }
      )
    }

    const existingTop = await prisma.cap.findUnique({ where: { topCode: topCapCode } })
    if (existingTop) {
      await pairingAlert(
        manufacturerId,
        "CRITICAL",
        "Duplicate cap codes read on the production line. The cap may be cloned.",
        { topCapCode, hiddenSerialId, lineId },
        0.98,
        bottle.batchId
      )
      return Response.json(
        { error: "Cap identity already exists. The cap may be cloned.", code: "DUPLICATE_CAP_IDENTITY" },
        { status: 409 }
      )
    }

    const hiddenHmacSig = crypto
      .createHmac("sha256", process.env.QR_SECRET!)
      .update(hiddenSerialId)
      .digest("hex")

    try {
      await prisma.cap.create({
        data: {
          bottleId: bottle.id,
          batchId: bottle.batchId,
          topCode: topCapCode,
          hiddenSerialId,
          hiddenHmacSig,
        },
      })
    } catch (err) {
      if (isUniqueViolation(err)) {
        return Response.json(
          { error: "Bottle or cap was paired by another request", code: "DUPLICATE_PAIRING" },
          { status: 409 }
        )
      }
      throw err
    }

    await touchKey()
    return recorded("new_cap", topCapCode)
  } catch (err) {
    console.error("[factory/pairing]", err)
    return Response.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// ── GET — Health check for scanner connectivity test ─────────────────────────

export async function GET() {
  return Response.json({
    status: "online",
    endpoint: "VerifyChain Factory Pairing API",
    version: "1.0",
    timestamp: new Date().toISOString(),
  })
}