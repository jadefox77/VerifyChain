import { getWorkspace } from "@/lib/workspace"
import { prisma } from "@/lib/prisma"
import { NextRequest } from "next/server"
import { makeCsvName } from "@/lib/batch-naming"
import { buildVerifyUrl, buildCapVerifyUrl } from "@/lib/serial"
import { packagingLabel } from "@/lib/packaging"
import { isoDay } from "@/lib/batch-facts"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  // Owners and team members who may download QR files (admins and factory
  // operators). Role and company are read from the database.
  const workspace = await getWorkspace("exportBatches")
  if (!workspace) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { manufacturer } = workspace

  const { batchId } = await params

  const batch = await prisma.batch.findFirst({
    where: { id: batchId, manufacturerId: manufacturer.id },
    include: {
      product: true,
      bottles: {
        include: { cap: true }, 
      },
    },
  })

  if (!batch) {
    return Response.json({ error: "Batch not found" }, { status: 404 })
  }

  const productName = batch.product?.name ?? "NoProduct"
  const authMode = batch.product?.authMode ?? "PAIRED"
  const generationMode = batch.generationMode ?? "PRE_PAIRED"
  const filename = makeCsvName(
    manufacturer.companyName,
    productName,
    batch.batchCode
  )

  const headers =
    authMode === "SINGLE"
      ? [
          "Unit #",
          "Serial ID",
          "Verification URL",
          "QR Filename",
          "Status",
        ]
      : generationMode === "UNPAIRED"
      ? [
          "Type",
          "Unit #",
          "Outer Code ID / Top Code",
          "Hidden Code ID",
          "QR Filename",
          "Status",
        ]
      : [
          "Unit #",
          "Outer Code ID",
          "Outer QR URL",
          "Outer QR Filename",
          "Top Code",
          "Hidden Code ID",
          "Hidden QR URL",
          "Hidden QR Filename",
          "Status",
        ]

  let rows: (string | number)[][] = []

  if (authMode === "SINGLE") {
    rows = batch.bottles.map((bottle, i) => [
      i + 1,
      bottle.serialId,
      buildVerifyUrl(bottle.serialId),
      `UNIT_${bottle.serialId}.png`,
      bottle.status,
    ])
  } else if (generationMode === "UNPAIRED") {
    const bottleRows: (string | number)[][] = batch.bottles.map(
      (bottle, i) => [
        "OUTER",
        i + 1,
        bottle.serialId,
        "",
        `UNIT_${bottle.serialId}.png`,
        bottle.status,
      ]
    )

    const unpairedCaps = await prisma.cap.findMany({
      where: { batchId: batch.id, bottleId: { equals: null } },
      select: {
        topCode: true,
        hiddenSerialId: true,
        status: true,
      },
    })

    const capRows: (string | number)[][] = unpairedCaps.map((cap, i) => [
      "HIDDEN",
      i + 1,
      cap.topCode,
      cap.hiddenSerialId,
      `HIDDEN_${cap.hiddenSerialId}.png`,
      cap.status,
    ])

    rows = [...bottleRows, ...capRows]
  } else {
    rows = batch.bottles.map((bottle, i) => {
      const cap = bottle.cap
      const bottleUrl = buildVerifyUrl(bottle.serialId)
      const capUrl = cap
        ? buildCapVerifyUrl(cap.hiddenSerialId, bottle.serialId)
        : ""

      return [
        i + 1,
        bottle.serialId,
        bottleUrl,
        `UNIT_${bottle.serialId}.png`,
        cap?.topCode ?? "",
        cap?.hiddenSerialId ?? "",
        capUrl,
        cap ? `HIDDEN_${cap.hiddenSerialId}.png` : "",
        bottle.status,
      ]
    })
  }

  const csv = [
    `# VerifyChain Africa serial export`,
    `# Manufacturer: ${manufacturer.companyName}`,
    `# Product: ${productName}`,
    `# Batch: ${batch.batchCode}`,
    ...(batch.lotNumber ? [`# Lot number: ${batch.lotNumber}`] : []),
    ...(batch.productionDate ? [`# Manufactured: ${isoDay(batch.productionDate)}`] : []),
    ...(batch.expiryDate ? [`# Expires: ${isoDay(batch.expiryDate)}`] : []),
    ...(batch.isPilot ? [`# Pilot batch: yes`] : []),
    `# Packaging: ${packagingLabel(batch.product?.packagingType) ?? "Not set"}`,
    `# Protection: ${authMode === "SINGLE" ? "Single code" : "Two codes (outer and hidden)"}`,
    ...(authMode === "SINGLE" ? [] : [`# Linking: ${generationMode === "UNPAIRED" ? "Linked on your line" : "Linked now"}`]),
    `# Units: ${batch.bottles.length}`,
    `# Region: ${batch.targetRegion ?? "Not specified"}`,
    `# Generated: ${new Date().toISOString()}`,
    `#`,
    headers.join(","),
    ...rows.map((r) => r.join(",")),
  ].join("\n")

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  })
}