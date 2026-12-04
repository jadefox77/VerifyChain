import { prisma } from "@/lib/prisma"

// A shopper scanned a code from a "linked on the production line" batch
// before the factory linked it. The product is not treated as fake: the
// shopper sees a neutral "not activated yet" result, and the brand gets one
// open alert per batch (its count goes up with each scan) so it can finish
// linking. Errors are logged, never shown to the shopper.

export const NOT_ACTIVATED_KIND = "NOT_ACTIVATED"

// Shown to the shopper. Neutral on purpose: the code is real, the brand has
// just not finished its own step.
export const NOT_ACTIVATED_MESSAGE =
  "This code is real, but the manufacturer has not finished activating it yet, so the product cannot be fully checked. This does not mean it is fake. Try again later, or contact the brand using the details on the pack."

export async function recordNotActivatedScan(input: {
  manufacturerId: string
  batchId: string
  batchCode: string
  code: string
  layer: "bottle" | "cap"
}): Promise<void> {
  try {
    const open = await prisma.alertLog.findFirst({
      where: {
        type: "PRODUCTION_PAIRING_FAIL",
        resolved: false,
        batchId: input.batchId,
        detail: { contains: `"kind":"${NOT_ACTIVATED_KIND}"` },
      },
      select: { id: true },
    })
    if (open) {
      await prisma.alertLog.update({ where: { id: open.id }, data: { affectedCount: { increment: 1 } } })
      return
    }
    await prisma.alertLog.create({
      data: {
        manufacturerId: input.manufacturerId,
        batchId: input.batchId,
        type: "PRODUCTION_PAIRING_FAIL",
        severity: "SUSPICIOUS",
        message: `Shoppers are scanning units from batch ${input.batchCode} that have not been linked on the production line yet. They are told the product is not activated. Link these units before they reach shops.`,
        detail: JSON.stringify({ kind: NOT_ACTIVATED_KIND, firstCode: input.code, layer: input.layer }),
        affectedCount: 1,
        confidenceScore: 1.0,
      },
    })
  } catch (error) {
    console.error("[not-activated] could not record the alert:", error)
  }
}
