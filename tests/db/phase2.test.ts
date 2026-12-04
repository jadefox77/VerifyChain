import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { verifyBottle } from "@/lib/verify"
import { verifyCapDetailed } from "@/lib/verify-cap"
import { getMonthlyUsage } from "@/lib/plans"
import { consumeEmailToken, createEmailToken, peekEmailToken } from "@/lib/email-tokens"
import { TEST_DB, makeBottle, makeManufacturer, resetDatabase } from "./setup"

describe.skipIf(!TEST_DB)("phase 2 (database)", () => {
  beforeEach(async () => {
    await resetDatabase()
    await prisma.verificationToken.deleteMany({})
  })
  afterAll(async () => {
    await prisma.$disconnect()
  })

  it("does not count pilot units toward the monthly allowance", async () => {
    const { manufacturer } = await makeManufacturer()
    const { batch } = await makeBottle(manufacturer.id, { authMode: "SINGLE", serialId: "PILOT0001" })
    await makeBottle(manufacturer.id, { authMode: "SINGLE", serialId: "REAL00001" })
    expect((await getMonthlyUsage(manufacturer.id, "FREE")).used).toBe(2)
    await prisma.batch.update({ where: { id: batch.id }, data: { isPilot: true } })
    expect((await getMonthlyUsage(manufacturer.id, "FREE")).used).toBe(1)
  })

  it("returns lot, dates and the pilot flag with a genuine single-code result", async () => {
    const { manufacturer } = await makeManufacturer()
    const { batch } = await makeBottle(manufacturer.id, { authMode: "SINGLE", serialId: "LOTSINGLE1" })
    await prisma.batch.update({
      where: { id: batch.id },
      data: { lotNumber: "LOT 24-118", expiryDate: new Date("2030-01-31T00:00:00Z"), isPilot: true },
    })
    const r = await verifyBottle({ serialId: "LOTSINGLE1" })
    expect(r.status).toBe("GENUINE_SINGLE")
    if (r.status !== "GENUINE_SINGLE") return
    expect(r.batch).toMatchObject({ lotNumber: "LOT 24-118", pilot: true, productionDate: null })
    expect(r.batch?.expiryDate?.toISOString()).toBe("2030-01-31T00:00:00.000Z")
  })

  it("returns batch details with a genuine hidden-code result", async () => {
    const { manufacturer } = await makeManufacturer()
    const { batch } = await makeBottle(manufacturer.id, { authMode: "PAIRED", serialId: "LOTPAIR01", withCap: "CAPLOTPAIR01XXXX" })
    await prisma.batch.update({ where: { id: batch.id }, data: { lotNumber: "L-9" } })
    const { result } = await verifyCapDetailed({ hiddenSerialId: "CAPLOTPAIR01XXXX", bottleSerialIds: ["LOTPAIR01"] })
    expect(result.status).toBe("GENUINE")
    if (result.status === "GENUINE") expect(result.batch?.lotNumber).toBe("L-9")
  })

  it("uses an email link once, and only for its purpose", async () => {
    const raw = await createEmailToken("verify", "Owner@Example.com")
    expect(await peekEmailToken("reset", raw)).toBeNull()
    expect(await consumeEmailToken("reset", raw)).toBeNull()
    expect(await peekEmailToken("verify", raw)).toBe("owner@example.com")
    expect(await consumeEmailToken("verify", raw)).toBe("owner@example.com")
    expect(await consumeEmailToken("verify", raw)).toBeNull()
  })

  it("keeps only the newest link working", async () => {
    const first = await createEmailToken("reset", "a@example.com")
    const second = await createEmailToken("reset", "a@example.com")
    expect(await consumeEmailToken("reset", first)).toBeNull()
    expect(await consumeEmailToken("reset", second)).toBe("a@example.com")
  })

  it("refuses an expired link", async () => {
    const raw = await createEmailToken("reset", "late@example.com")
    await prisma.verificationToken.updateMany({ data: { expires: new Date(Date.now() - 1000) } })
    expect(await consumeEmailToken("reset", raw)).toBeNull()
  })
})
