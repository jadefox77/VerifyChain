"use server"

import { prisma } from "@/lib/prisma"
import { requireWorkspace } from "@/lib/workspace"
import {
  generateSerialId,
  generateTopCapCode,
  generateHiddenSerialId,
} from "@/lib/serial"
import { redirect } from "next/navigation"
import nodeCrypto from "crypto"
import { makeManufacturerCode } from "@/lib/batch-naming"
import { getMonthlyUsage } from "@/lib/plans"
import { checkBatchFacts } from "@/lib/batch-facts"
import { checkPilotBatch } from "@/lib/pilot"
import { notifyUsageIfNear } from "@/lib/notify"

export async function generateBatch(formData: FormData) {
  const { manufacturer, pilot } = await requireWorkspace("createBatches")

  const productId = formData.get("productId") as string
  const quantity = parseInt(formData.get("quantity") as string, 10)
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500)
  const targetRegion = String(formData.get("targetRegion") ?? "").trim()
  const generationMode =
    formData.get("generationMode") === "UNPAIRED" ? "UNPAIRED" : "PRE_PAIRED"

  if (!productId || isNaN(quantity) || quantity < 1 || quantity > 5000)
    return

  // Inactive products keep their existing codes working, but get no new batches.
  const product = await prisma.product.findFirst({
    where: { id: productId, manufacturerId: manufacturer.id, active: true },
  })
  if (!product) return

  // Optional manufacture date, expiry date and the manufacturer's lot number,
  // shown to shoppers on a genuine result.
  const facts = checkBatchFacts({
    productionDate: formData.get("productionDate"),
    expiryDate: formData.get("expiryDate"),
    lotNumber: formData.get("lotNumber"),
  })
  if (!facts.ok) redirect(`/dashboard/batches?error=${facts.error}`)

  // Pilot stage: one batch of up to 100 units, not counted toward the plan.
  if (pilot) {
    const existing = await prisma.batch.count({ where: { manufacturerId: manufacturer.id, isPilot: true } })
    const check = checkPilotBatch(existing, quantity)
    if (!check.ok) redirect(`/dashboard/batches?error=${check.reason}`)
  }

  // Soft plan limit: batches are allowed while this month's usage is under the
  // allowance. Once it is reached, new batches wait until the allowance resets
  // or the plan changes. Checked here for a quick answer, and again inside the
  // transaction below, where it cannot race another batch.
  // A pilot batch does not count toward the allowance, so it skips this.
  const usage = pilot ? null : await getMonthlyUsage(manufacturer.id, manufacturer.subscriptionPlan)
  if (usage?.state === "over") redirect("/dashboard/batches?error=limit")

  const mfrCode = makeManufacturerCode(manufacturer.companyName)
  const date = new Date().toISOString().split("T")[0].replace(/-/g, "")
  const random = Math.random().toString(36).substring(2, 6).toUpperCase()
  const batchCode = `VC-${mfrCode}-${date}-${random}`

  // The batch, its bottles and its caps are written in one transaction. If
  // anything fails or times out halfway, nothing is saved, so there are never
  // bottles without caps. A 5,000 unit batch takes a few seconds, so the
  // transaction gets up to 50 seconds (the page allows 60, see maxDuration
  // in app/dashboard/batches/page.tsx).
  const batch = await prisma.$transaction(
    async (tx) => {
      // One batch at a time per manufacturer. Two batches submitted together
      // would otherwise both pass the usage check. The lock is released when
      // the transaction ends, and other manufacturers are not affected.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"batch:" + manufacturer.id}))`
      if (pilot) {
        // Checked again under the lock, so two pilot batches cannot both pass.
        const pilots = await tx.batch.count({ where: { manufacturerId: manufacturer.id, isPilot: true } })
        if (!checkPilotBatch(pilots, quantity).ok) return "pilot_used" as const
      } else {
        const current = await getMonthlyUsage(manufacturer.id, manufacturer.subscriptionPlan, tx)
        if (current.state === "over") return null
      }

      const batch = await tx.batch.create({
        data: {
          manufacturerId: manufacturer.id,
          productId,
          bottleCount: quantity,
          notes: notes || null,
          targetRegion: targetRegion || null,
          batchCode,
          generationMode,
          productionDate: facts.productionDate,
          expiryDate: facts.expiryDate,
          lotNumber: facts.lotNumber,
          isPilot: pilot,
        },
      })

      // Generate bottles
      const bottlesData = Array.from({ length: quantity }, () => {
        const serialId = generateSerialId()
        return {
          serialId,
          batchId: batch.id,
          manufacturerId: manufacturer.id,
          hmacSig: nodeCrypto
            .createHmac("sha256", process.env.QR_SECRET!)
            .update(serialId)
            .digest("hex"),
        }
      })

      await tx.bottle.createMany({ data: bottlesData })

      // Pre-paired: link each cap directly to its bottle
      if (product.authMode === "PAIRED" && generationMode === "PRE_PAIRED") {
        const bottles = await tx.bottle.findMany({
          where: { batchId: batch.id },
          select: { id: true },
        })

        const capsData = bottles.map((bottle) => {
          const hiddenSerialId = generateHiddenSerialId()
          return {
            bottleId: bottle.id,
            topCode: generateTopCapCode(),
            hiddenSerialId,
            hiddenHmacSig: nodeCrypto
              .createHmac("sha256", process.env.QR_SECRET!)
              .update(hiddenSerialId)
              .digest("hex"),
          }
        })

        await tx.cap.createMany({ data: capsData })
      }

      // Unpaired: cap identities with no bottle yet, linked on the production line
      if (product.authMode === "PAIRED" && generationMode === "UNPAIRED") {
        const capsData = Array.from({ length: quantity }, () => {
          const hiddenSerialId = generateHiddenSerialId()
          return {
            topCode: generateTopCapCode(),
            hiddenSerialId,
            hiddenHmacSig: nodeCrypto
              .createHmac("sha256", process.env.QR_SECRET!)
              .update(hiddenSerialId)
              .digest("hex"),
            batchId: batch.id,
          }
        })

        await tx.cap.createMany({ data: capsData })
      }

      return batch
    },
    { maxWait: 10_000, timeout: 50_000 }
  )

  // Another batch used up the allowance while this one waited.
  if (!batch) redirect("/dashboard/batches?error=limit")
  if (batch === "pilot_used") redirect("/dashboard/batches?error=pilot_used")

  // Once a month, email the company when it passes 80% of its allowance.
  if (!pilot) await notifyUsageIfNear(manufacturer.id)

  redirect(`/dashboard/batches/${batch.id}`)
}