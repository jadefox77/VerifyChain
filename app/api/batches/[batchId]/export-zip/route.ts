import { getWorkspace } from "@/lib/workspace"
import { prisma } from "@/lib/prisma"
import { NextRequest } from "next/server"
import QRCode from "qrcode"
import JSZip from "jszip"
import { makeBatchZipName } from "@/lib/batch-naming"
import { buildVerifyUrl, buildCapVerifyUrl, buildUnpairedCapVerifyUrl } from "@/lib/serial"
import { packagingLabel } from "@/lib/packaging"
import { shopperTerms } from "@/lib/verify-copy"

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
  const baseName = makeBatchZipName(
    manufacturer.companyName,
    productName,
    batch.batchCode
  )

  const zip = new JSZip()
  const qrPng = (url: string) =>
    QRCode.toBuffer(url, { errorCorrectionLevel: "H", width: 400, margin: 2 })

  // Wording for the printer and the packing line, based on the product's
  // packaging and hidden code hint.
  const terms = shopperTerms({
    packagingType: batch.product?.packagingType ?? null,
    hiddenCodeHint: batch.product?.hiddenCodeHint ?? null,
  })
  const packaging = packagingLabel(batch.product?.packagingType) ?? "Not set"

  if (authMode === "SINGLE") {
    const folder = zip.folder("unit-codes")!
    for (const bottle of batch.bottles) {
      folder.file(`UNIT_${bottle.serialId}.png`, await qrPng(buildVerifyUrl(bottle.serialId)))
    }
  } else if (generationMode === "UNPAIRED") {
    const outerFolder = zip.folder("outer-codes")!
    const hiddenFolder = zip.folder("hidden-codes")!

    for (const bottle of batch.bottles) {
      outerFolder.file(`UNIT_${bottle.serialId}.png`, await qrPng(buildVerifyUrl(bottle.serialId)))
    }

    const unpairedCaps = await prisma.cap.findMany({
      where: { batchId: batch.id, bottleId: { equals: null } },
      select: { topCode: true, hiddenSerialId: true },
    })

    for (const cap of unpairedCaps) {
      hiddenFolder.file(
        `HIDDEN_${cap.hiddenSerialId}.png`,
        await qrPng(buildUnpairedCapVerifyUrl(cap.hiddenSerialId))
      )
    }
  } else {
    const outerFolder = zip.folder("outer-codes")!
    const hiddenFolder = zip.folder("hidden-codes")!

    for (const bottle of batch.bottles) {
      outerFolder.file(`UNIT_${bottle.serialId}.png`, await qrPng(buildVerifyUrl(bottle.serialId)))
      if (bottle.cap) {
        hiddenFolder.file(
          `HIDDEN_${bottle.cap.hiddenSerialId}.png`,
          await qrPng(buildCapVerifyUrl(bottle.cap.hiddenSerialId, bottle.serialId))
        )
      }
    }
  }

  const readmeLines = [
    `VerifyChain Africa batch export`,
    `===================================`,
    `Manufacturer : ${manufacturer.companyName}`,
    `Product      : ${productName}`,
    `Packaging    : ${packaging}`,
    `Batch code   : ${batch.batchCode}`,
    `Protection   : ${authMode === "SINGLE" ? "Single code" : "Two codes (outer and hidden)"}`,
    ...(authMode === "SINGLE"
      ? []
      : [`Linking      : ${generationMode === "UNPAIRED" ? "Linked on your line" : "Linked now"}`]),
    `Units        : ${batch.bottles.length}`,
    `Region       : ${batch.targetRegion ?? "Not specified"}`,
    `Generated    : ${new Date().toISOString()}`,
    ``,
    authMode === "SINGLE"
      ? [
          `SINGLE-CODE INSTRUCTIONS`,
          `------------------------`,
          `/unit-codes/   One QR per unit. Print each on one ${terms.unit}.`,
          `Shoppers scan one code. There is no hidden code.`,
          ``,
          `For extra protection, print the code under a scratch-off`,
          `panel or across the seal, so it cannot be read or copied`,
          `before the product is bought.`,
        ].join("\n")
      : generationMode === "UNPAIRED"
      ? [
          `LINKED ON YOUR LINE: INSTRUCTIONS`,
          `---------------------------------`,
          `/outer-codes/    Print on the outside of each ${terms.unit} (shoppers scan it first)`,
          `/hidden-codes/   Print where shoppers only see it after opening: ${terms.where}`,
          ``,
          `IMPORTANT: outer and hidden codes are NOT linked yet.`,
          `Each unit must be linked on the production line by a`,
          `scanner using your company's factory key (dashboard,`,
          `Line scanners) and POST /api/factory/pairing.`,
          `VerifyChain staff can also record links by hand.`,
          ``,
          `Until a unit is linked, shoppers who scan either code`,
          `are told the product is not activated yet.`,
        ].join("\n")
      : [
          `LINKED NOW: INSTRUCTIONS`,
          `------------------------`,
          `/outer-codes/    Print on the outside of each ${terms.unit} (shoppers scan it first)`,
          `/hidden-codes/   Print where shoppers only see it after opening: ${terms.where}`,
          `Each UNIT_xxx.png is already linked to one HIDDEN_xxx.png.`,
          `The CSV export lists which hidden code goes with which unit.`,
          `Keep each pair on the same unit. Do not mix codes across units.`,
        ].join("\n"),
  ]

  zip.file("README.txt", readmeLines.join("\n"))

  const zipBuffer = await zip.generateAsync({ type: "nodebuffer" })

  return new Response(new Uint8Array(zipBuffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${baseName}.zip"`,
    },
  })
}