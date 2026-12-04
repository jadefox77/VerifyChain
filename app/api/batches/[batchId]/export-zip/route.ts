import { getWorkspace } from "@/lib/workspace"
import { prisma } from "@/lib/prisma"
import { NextRequest } from "next/server"
import { makeBatchZipName } from "@/lib/batch-naming"
import { buildVerifyUrl, buildCapVerifyUrl, buildUnpairedCapVerifyUrl } from "@/lib/serial"
import { packagingLabel } from "@/lib/packaging"
import { shopperTerms } from "@/lib/verify-copy"
import { ZipStreamWriter } from "@/lib/zip-stream"
import { CAPTIONS, printGuide, qrPng, qrSvg, readPrintOptions } from "@/lib/print-kit"
import { formatDay } from "@/lib/batch-facts"

// The ZIP is streamed: each QR file is sent as soon as it is made, so the
// download starts at once and the archive is never held in memory. A full
// 5,000-unit two-code batch as PNG still takes a while to generate, so the
// route is allowed up to 300 seconds (Vercel applies the plan's own limit if
// that is lower). SVG files are much quicker to make.
export const maxDuration = 300

// ?format=png|svg  ?ecc=M|Q|H  ?label=1 (SVG only: code id and caption under each QR)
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
  const opts = readPrintOptions(req.nextUrl.searchParams)

  const batch = await prisma.batch.findFirst({
    where: { id: batchId, manufacturerId: manufacturer.id },
    include: {
      product: true,
      bottles: {
        orderBy: { createdAt: "asc" },
        select: { serialId: true, cap: { select: { hiddenSerialId: true, topCode: true } } },
      },
    },
  })

  if (!batch) {
    return Response.json({ error: "Batch not found" }, { status: 404 })
  }

  const unpairedCaps =
    batch.product?.authMode !== "SINGLE" && batch.generationMode === "UNPAIRED"
      ? await prisma.cap.findMany({
          where: { batchId: batch.id, bottleId: { equals: null } },
          select: { topCode: true, hiddenSerialId: true },
        })
      : []

  const productName = batch.product?.name ?? "NoProduct"
  const authMode = batch.product?.authMode ?? "PAIRED"
  const generationMode = batch.generationMode ?? "PRE_PAIRED"
  const baseName = makeBatchZipName(manufacturer.companyName, productName, batch.batchCode)

  // Wording for the printer and the packing line, based on the product's
  // packaging and hidden code hint.
  const terms = shopperTerms({
    packagingType: batch.product?.packagingType ?? null,
    hiddenCodeHint: batch.product?.hiddenCodeHint ?? null,
  })
  const packaging = packagingLabel(batch.product?.packagingType) ?? "Not set"
  const ext = opts.format
  const hasTopCodes = authMode !== "SINGLE" && Boolean(terms.topCodeLabel)

  const qr = async (url: string, id: string, caption: string): Promise<Uint8Array | string> =>
    opts.format === "svg" ? qrSvg(url, opts, { id, caption }) : qrPng(url, opts)

  const readme = [
    `VerifyChain Africa batch export`,
    `===================================`,
    `Manufacturer : ${manufacturer.companyName}`,
    `Product      : ${productName}`,
    `Packaging    : ${packaging}`,
    `Batch code   : ${batch.batchCode}`,
    ...(batch.lotNumber ? [`Lot number   : ${batch.lotNumber}`] : []),
    ...(batch.productionDate ? [`Manufactured : ${formatDay(batch.productionDate)}`] : []),
    ...(batch.expiryDate ? [`Expires      : ${formatDay(batch.expiryDate)}`] : []),
    ...(batch.isPilot ? [`Pilot batch  : Yes (shoppers are told it is a pilot batch)`] : []),
    `Protection   : ${authMode === "SINGLE" ? "Single code" : "Two codes (outer and hidden)"}`,
    ...(authMode === "SINGLE"
      ? []
      : [`Linking      : ${generationMode === "UNPAIRED" ? "Linked on your line" : "Linked now"}`]),
    `Units        : ${batch.bottles.length}`,
    `Files        : ${ext.toUpperCase()}, error correction ${opts.ecc}${opts.label ? ", with code and caption" : ""}`,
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
            ...(hasTopCodes ? [`top-codes.csv    The short code to print on top of each hidden code's cap or lid`] : []),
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
            ...(hasTopCodes ? [`top-codes.csv    The short code to print on top of each unit's cap or lid`] : []),
            `Each UNIT_xxx file is already linked to one HIDDEN_xxx file.`,
            `The CSV export lists which hidden code goes with which unit.`,
            `Keep each pair on the same unit. Do not mix codes across units.`,
          ].join("\n"),
    ``,
    `See PRINT-GUIDE.txt for sizes, white space and placement.`,
  ].join("\n")

  const guide = printGuide({ opts, twoCodes: authMode !== "SINGLE", unit: terms.unit, where: terms.where, hasTopCodes })

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new ZipStreamWriter((chunk) => controller.enqueue(chunk))
      try {
        zip.addFile("README.txt", readme)
        zip.addFile("PRINT-GUIDE.txt", guide)

        if (hasTopCodes) {
          const rows =
            generationMode === "UNPAIRED"
              ? ["Hidden Code ID,Top Code", ...unpairedCaps.map((c) => `${c.hiddenSerialId},${c.topCode}`)]
              : [
                  "Outer Code ID,Top Code",
                  ...batch.bottles.filter((b) => b.cap).map((b) => `${b.serialId},${b.cap!.topCode}`),
                ]
          zip.addFile("top-codes.csv", rows.join("\n"))
        }

        if (authMode === "SINGLE") {
          for (const b of batch.bottles) {
            zip.addFile(`unit-codes/UNIT_${b.serialId}.${ext}`, await qr(buildVerifyUrl(b.serialId), b.serialId, CAPTIONS.outer))
          }
        } else if (generationMode === "UNPAIRED") {
          for (const b of batch.bottles) {
            zip.addFile(`outer-codes/UNIT_${b.serialId}.${ext}`, await qr(buildVerifyUrl(b.serialId), b.serialId, CAPTIONS.outer))
          }
          for (const c of unpairedCaps) {
            zip.addFile(
              `hidden-codes/HIDDEN_${c.hiddenSerialId}.${ext}`,
              await qr(buildUnpairedCapVerifyUrl(c.hiddenSerialId), c.hiddenSerialId, CAPTIONS.hidden)
            )
          }
        } else {
          for (const b of batch.bottles) {
            zip.addFile(`outer-codes/UNIT_${b.serialId}.${ext}`, await qr(buildVerifyUrl(b.serialId), b.serialId, CAPTIONS.outer))
            if (b.cap) {
              zip.addFile(
                `hidden-codes/HIDDEN_${b.cap.hiddenSerialId}.${ext}`,
                await qr(buildCapVerifyUrl(b.cap.hiddenSerialId, b.serialId), b.cap.hiddenSerialId, CAPTIONS.hidden)
              )
            }
          }
        }

        zip.finish()
        controller.close()
      } catch (error) {
        console.error("Batch ZIP export failed:", batch.id, error)
        controller.error(error)
      }
    },
  })

  const suffix = opts.format === "svg" ? "-svg" : ""
  return new Response(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${baseName}${suffix}.zip"`,
      "Cache-Control": "no-store",
    },
  })
}
