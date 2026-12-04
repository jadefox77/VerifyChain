import QRCode from "qrcode"
import { formatSerialId } from "@/lib/serial-format"

// What goes in a batch's QR download (audit items U-07, U-08): PNG or SVG
// files, a choice of error correction, an optional printed code and caption
// under each QR, a top-code list for caps and lids, and a print guide.

export type QrFormat = "png" | "svg"
export type QrErrorLevel = "M" | "Q" | "H"

export type PrintOptions = {
  format: QrFormat
  ecc: QrErrorLevel
  // Print the code's id and a short caption under each QR. SVG only, since
  // the PNG renderer cannot draw text.
  label: boolean
}

export const DEFAULT_PRINT_OPTIONS: PrintOptions = { format: "png", ecc: "H", label: false }

// Reads ?format=svg&label=1&ecc=M, or the batch page's ?kit=png|svg|svg-label.
export function readPrintOptions(params: URLSearchParams): PrintOptions {
  const kit = params.get("kit")
  if (kit === "svg" || kit === "svg-label") {
    params = new URLSearchParams(params)
    params.set("format", "svg")
    if (kit === "svg-label") params.set("label", "1")
  }
  const format: QrFormat = params.get("format") === "svg" ? "svg" : "png"
  const e = params.get("ecc")
  const ecc: QrErrorLevel = e === "M" || e === "Q" ? e : "H"
  const label = format === "svg" && params.get("label") === "1"
  return { format, ecc, label }
}

// Four modules of white space around each code, the size the QR standard asks for.
export const QUIET_ZONE = 4

export const CAPTIONS = {
  outer: "Scan to check it is genuine",
  hidden: "Scan to finish the check",
} as const

export async function qrPng(url: string, opts: PrintOptions): Promise<Uint8Array> {
  const buf = await QRCode.toBuffer(url, { errorCorrectionLevel: opts.ecc, width: 400, margin: QUIET_ZONE })
  return new Uint8Array(buf)
}

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

// An SVG QR. With a label, the code's id and a caption are added below it,
// in the same SVG, scaled to the QR so they stay in proportion at any size.
export async function qrSvg(
  url: string,
  opts: PrintOptions,
  label?: { id: string; caption: string }
): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: opts.ecc, margin: QUIET_ZONE })
  if (!opts.label || !label) return svg

  const size = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1] ?? 0)
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
  if (!size || !inner) return svg

  const line = size * 0.075
  const extra = line * 3.2
  const h = size + extra
  const mid = size / 2
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${h.toFixed(2)}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${h.toFixed(2)}" fill="#ffffff"/>` +
    inner +
    `<text x="${mid}" y="${(size + line * 0.9).toFixed(2)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${line.toFixed(2)}" font-weight="700" fill="#000000" letter-spacing="${(line * 0.08).toFixed(2)}">${escapeXml(formatSerialId(label.id))}</text>` +
    `<text x="${mid}" y="${(size + line * 2.3).toFixed(2)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${(line * 0.8).toFixed(2)}" fill="#000000">${escapeXml(label.caption)}</text>` +
    `</svg>\n`
  )
}

const ECC_TEXT: Record<QrErrorLevel, string> = {
  M: "M (medium). Smaller squares inside the code, so it stays readable when printed small, but it copes less well with scratches or smudges.",
  Q: "Q (quartile). A middle setting.",
  H: "H (high). Readable even when up to about a third of the code is damaged. Needs a slightly larger print size.",
}

// A plain-text print guide included in every ZIP.
export function printGuide(p: {
  opts: PrintOptions
  twoCodes: boolean
  unit: string
  where: string
  hasTopCodes: boolean
}): string {
  const lines = [
    "VerifyChain print guide",
    "=======================",
    "",
    "SIZE",
    "- We suggest printing each QR code at least 20 mm wide. If you need to go smaller, test the size on your real packaging with several phones first. Curved and shiny surfaces need more room.",
    `- Keep a clear white border around every code. The files already include one (${QUIET_ZONE} squares wide). Do not crop it or print over it.`,
    "- Print dark on light. Black on white works best. Do not print a code in reverse (light on dark).",
    "",
    "FILES",
    p.opts.format === "svg"
      ? "- SVG files are vector graphics: they stay sharp at any size. Use them for label and packaging artwork."
      : "- PNG files are 400 by 400 pixels. Do not print them larger than about 35 mm, or the edges may blur. For larger sizes, download SVG files from the batch page.",
    p.opts.label
      ? "- Each code has its id and a short caption printed under it. Shoppers use the caption to know the code is for checking the product."
      : "- To print the code's id and a \"Scan to check it is genuine\" caption under each QR, download SVG with labels from the batch page.",
    `- Error correction: ${ECC_TEXT[p.opts.ecc]}`,
    "- For variable-data printing on a high-volume line, use the CSV download from the batch page. It lists every code's link, so your printer's software can generate the QR codes itself.",
    "",
    "PLACEMENT",
    `- Outer code: on the outside of each ${p.unit}, where a shopper sees it before buying.`,
  ]
  if (p.twoCodes) {
    lines.push(
      `- Hidden code: ${p.where}, where a shopper can only reach it after opening. It must not be visible or scannable while the ${p.unit} is sealed.`,
      "- Each outer code has its own hidden code. Keep each pair on the same unit, as the CSV lists them."
    )
  }
  if (p.hasTopCodes) {
    lines.push(
      "- Top codes (top-codes.csv): a short code to print on top of each cap or lid, matched to its unit. The scan page shows shoppers this code and asks them to compare it with their cap or lid, so print it on every unit."
    )
  }
  lines.push(
    "",
    "BEFORE A FULL PRINT RUN",
    "- Print a few codes on the real packaging and scan them with two or three different phones.",
    "- Remember that scanning a code checks it. Use spare codes for testing, not ones you will sell."
  )
  return lines.join("\n")
}
