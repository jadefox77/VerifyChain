// Every sentence a shopper reads on the scan pages, in one place.
//
// The verification engine (lib/verify.ts, lib/verify-cap.ts) decides the
// status. This module decides the words, based on the product's packaging
// and the brand's "where is the hidden code" hint, so a cream in a box and a
// drink in a bottle each get instructions that make sense for them.
// No server imports: the scan page components use it too.
//
// Internal names stay as they are: a "bottle" in the database is the unit and
// its outer code, a "cap" is the hidden code.

import type { PackagingKey } from "@/lib/packaging"

export type ShopperPackaging = {
  packagingType: string | null
  hiddenCodeHint: string | null
}

export type ShopperTerms = {
  // What the shopper holds: "bottle", "jar", "box", "pack"...
  unit: string
  // Where the hidden code is, finishing "You will find it ...".
  where: string
  // How to describe the code on the outside.
  outerCode: string
  // The same, for "the one you opened".
  outerCodeOpened: string
  // Label for the code printed on top of a closure, or null to hide it.
  topCodeLabel: string | null
}

const UNIT: Record<PackagingKey, string> = {
  bottle: "bottle",
  jar: "jar",
  can_tin: "tin",
  sachet_pouch: "pack",
  box_carton: "box",
  bag_wrapper: "pack",
  tube_tub: "pack",
  blister: "pack",
  other: "pack",
}

const DEFAULT_WHERE: Record<PackagingKey, string> = {
  bottle: "inside the cap",
  jar: "inside the lid",
  can_tin: "under the lid",
  sachet_pouch: "inside the pack",
  box_carton: "inside the box",
  bag_wrapper: "inside the pack",
  tube_tub: "under the cap or seal",
  blister: "inside the pack",
  other: "inside the pack",
}

function key(p: ShopperPackaging | null | undefined): PackagingKey | null {
  const v = p?.packagingType
  return v && v in UNIT ? (v as PackagingKey) : null
}

// Brands type the hint, so tidy it: no trailing full stop, lower-case start
// unless it looks like a name.
function tidyHint(hint: string | null | undefined): string | null {
  const h = (hint ?? "").trim().replace(/[.\s]+$/, "")
  if (!h) return null
  return /^[A-Z][a-z]/.test(h) ? h[0].toLowerCase() + h.slice(1) : h
}

export function shopperTerms(p?: ShopperPackaging | null): ShopperTerms {
  const k = key(p)
  const unit = k ? UNIT[k] : "pack"
  return {
    unit,
    where: tidyHint(p?.hiddenCodeHint) ?? (k ? DEFAULT_WHERE[k] : "inside the pack"),
    outerCode: k === "bottle" ? "the QR code on the bottle label" : `the QR code on the outside of the ${unit}`,
    outerCodeOpened:
      k === "bottle"
        ? "the QR code on the label of the bottle you opened"
        : `the QR code on the outside of the ${unit} you opened`,
    topCodeLabel: k === "bottle" ? "Code printed on top of the cap" : k === "jar" ? "Code printed on top of the lid" : null,
  }
}

// ── Engine messages (returned by the web scan and the /api/v1 API) ──────────

export const engineCopy = {
  invalidCode:
    "This code is not valid. It may have been altered, or the product may not be genuine.",

  outerNotFound:
    "We could not find this code in our records. The product may not be genuine.",

  outerFlagged:
    "This product has been flagged as suspicious. Do not use it, and keep the packaging if you can.",

  singleAlreadyUsed: (t: ShopperTerms) =>
    `This code has already been used to verify a product. If you have just opened this ${t.unit}, it may not be genuine.`,

  // Say only what one code can prove: the code was issued by the
  // manufacturer and has not been checked before. A copy of the code,
  // scanned first, would get this same answer.
  singleGenuine: (productName: string) =>
    `This is a real ${productName} code, and this is the first time it has been checked.`,

  hiddenFlaggedFromOuter:
    "The hidden code on this product has been flagged as suspicious. Do not use it.",

  pairedAlreadyChecked:
    "This product has already been opened and checked. If you bought it sealed, it may not be genuine.",

  hiddenOpenedBeforeOuter:
    "The hidden code inside this product has already been scanned, so it has been opened before. It may have been refilled or repacked. Do not use it.",

  promptHidden: (productName: string, t: ShopperTerms) =>
    `Product found: ${productName}. Open it and scan the hidden code ${t.where} to finish the check.`,

  hiddenNotFound:
    "We could not find this hidden code in our records. The product may not be genuine.",

  hiddenFlaggedMismatch:
    "This hidden code was scanned with a different product's outer code more than once, so it has been flagged. The product may have been refilled or repacked. Do not use it, and keep the packaging.",

  hiddenNeedsOuterAfterMismatch: (t: ShopperTerms) =>
    `This hidden code was recently scanned with a different ${t.unit}'s code, so it cannot be checked on its own. Scan ${t.outerCodeOpened} first, then scan this hidden code again.`,

  mismatchRepeat: (t: ShopperTerms) =>
    `This hidden code still does not match the ${t.unit} you scanned. If both codes are on the same ${t.unit}, the hidden code may have come from another one, and the product may have been refilled or repacked. The hidden code has been flagged. Do not use it, and keep the packaging.`,

  mismatchRetry: (t: ShopperTerms) =>
    `This hidden code does not belong to the ${t.unit} you scanned. If you opened a different ${t.unit}, scan ${t.outerCodeOpened}, then scan this hidden code again. Nothing has been marked as opened yet. If the same mismatch happens again, the hidden code will be flagged.`,

  sameShopperRecheck:
    "You already checked this product, and it was genuine when its hidden code was first checked.",

  hiddenUsedBefore:
    "This hidden code has already been scanned. If you have just opened the product yourself, it may have been refilled or repacked.",

  driftFlagged:
    "Many products from this batch have been scanned far from the area they were supplied to, so this one has been flagged for review. Check with the seller before you use it.",

  hiddenGenuine: (productName: string) =>
    `This ${productName} is genuine. This is the first time its hidden code has been checked.`,

  needsOuterFirst: (t: ShopperTerms) =>
    `Scan ${t.outerCode} first, then scan the hidden code ${t.where} within 10 minutes.`,
}

// ── Screen copy (titles, steps and notes on the scan pages) ─────────────────

export const screenCopy = {
  connectionError: "We could not complete the check. Check your internet connection and try again.",
  waitTitle: "Please wait a moment",

  // Outer code page
  checkTitle: "Check this product",
  checkIntro: "Tap the button to confirm this product is genuine. Your result appears on this screen in a few seconds.",
  couldNotVerify: "We could not verify this product",
  doNotUse: "Do not use this product",
  notActivated: "Not activated yet",
  openedBefore: "This product has been opened before",
  alreadyChecked: "Already checked",
  genuineFirstCheck: "Genuine code, first check",
  singleNote:
    "A single code can be copied, and this check cannot tell an original pack from a copy that is scanned first. What it does mean: nobody had checked this code before you. If anyone scans it again, they will be told it was already checked, and scans from another phone are flagged to the manufacturer. Check the seal and packaging too.",
  productFound: "Product found",
  stepTwoOfTwo: "Step 2 of 2",
  scanHiddenTitle: (t: ShopperTerms) => `Open the ${t.unit} and scan the hidden code`,
  scanHiddenSteps: (t: ShopperTerms) => [
    `Open the ${t.unit}.`,
    `Find the QR code ${t.where}.`,
    "Scan it with this phone's camera and tap Confirm.",
  ],
  topCodeNote: (t: ShopperTerms) =>
    `If this does not match the code on your ${t.unit === "jar" ? "lid" : t.unit === "bottle" ? "cap" : "pack"}, it may have been swapped.`,

  // Hidden code page
  finalStep: "Final step",
  confirmTitle: "Confirm the hidden code",
  confirmIntro: (t: ShopperTerms) =>
    `Only tap once the ${t.unit} is open. Confirming marks this code as used, so it cannot be reused on another ${t.unit}.`,
  confirmButton: "Confirm",
  genuine: "Genuine product",
  codesLabel: "Outer and hidden code",
  codesMatched: "Matched",
  codesHiddenOnly: "Checked without the outer code",
  hiddenOnlyNote: (t: ShopperTerms) =>
    `Next time, scan ${t.outerCode} first. That lets us also confirm the hidden code belongs to this ${t.unit}.`,
  outsideRegionNote:
    "This product was checked outside the area it was supplied to. Stock does move between states, so this does not mean it is fake. We have let the brand know.",
  youAlreadyChecked: "You already checked this product",
  firstOpened: "First opened",
  firstLocation: "First location",
  hiddenCheckedBefore: "This hidden code was scanned before",
  scanTheOneYouOpened: (t: ShopperTerms) => `Scan the ${t.unit} you opened`,
  codesDoNotMatch: "The codes do not match",
  flaggedForReview: "Flagged for review",
  scanOuterFirst: "Scan the outside code first",
  couldNotVerifyCode: "We could not verify this code",

  // Batch details on a genuine result (P-06) and the pilot marker (U-04)
  genuineButExpired: "Genuine, but past its expiry date",
  manufactured: "Manufactured",
  expires: "Expires",
  lot: "Lot",
  expiredNote: (day: string) =>
    `The code is genuine, but this product's expiry date (${day}) has passed. Do not use it after its expiry date. Tell the seller.`,
  pilotNote:
    "This code comes from a pilot batch, a small test run the brand made before printing at full scale. The check is real.",

  // Failure guidance, shown under every red or amber result
  whatToDo: [
    "Do not use this product.",
    "Keep the product, its packaging and your receipt if you have them.",
    "Tell the seller, and contact the brand using the details on the pack.",
  ],
}

// Rows for the result card from a batch's manufacture date, expiry and lot
// number. Only the details the manufacturer filled in are shown.
export function batchDetailRows(
  batch: { lotNumber: string | null; productionDate: Date | string | null; expiryDate: Date | string | null } | null | undefined,
  formatDay: (d: Date | string) => string
): { label: string; value: string }[] {
  if (!batch) return []
  const rows: { label: string; value: string }[] = []
  if (batch.productionDate) rows.push({ label: screenCopy.manufactured, value: formatDay(batch.productionDate) })
  if (batch.expiryDate) rows.push({ label: screenCopy.expires, value: formatDay(batch.expiryDate) })
  if (batch.lotNumber) rows.push({ label: screenCopy.lot, value: batch.lotNumber })
  return rows
}
