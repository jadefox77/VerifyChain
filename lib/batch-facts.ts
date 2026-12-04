// Manufacture date, expiry date and lot number on a batch (audit item P-06).
// Dates are calendar days with no time. They are stored as midnight UTC of
// that day and always formatted in UTC, so a date never shifts by a day.

export const LOT_NUMBER_MAX = 40

export type BatchFacts = {
  lotNumber: string | null
  productionDate: Date | null
  expiryDate: Date | null
  pilot: boolean
}

export function batchFacts(batch: {
  lotNumber?: string | null
  productionDate?: Date | null
  expiryDate?: Date | null
  isPilot?: boolean | null
}): BatchFacts {
  return {
    lotNumber: batch.lotNumber ?? null,
    productionDate: batch.productionDate ?? null,
    expiryDate: batch.expiryDate ?? null,
    pilot: Boolean(batch.isPilot),
  }
}

// "2026-12-04" to a Date at midnight UTC, or null for blank or invalid input.
export function parseDay(value: unknown): Date | null {
  const s = String(value ?? "").trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00.000Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null
  return d
}

// "4 Dec 2026"
export function formatDay(d: Date | string): string {
  return new Date(d).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
}

// "2026-12-04", for the API and CSV
export function isoDay(d: Date | string): string {
  return new Date(d).toISOString().slice(0, 10)
}

// Letters, digits, spaces and . / - _ only, so a lot number prints cleanly.
export function cleanLotNumber(value: unknown): string | null {
  const s = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LOT_NUMBER_MAX)
  if (!s) return null
  return /^[A-Za-z0-9 ./_-]+$/.test(s) ? s : null
}

export type BatchDatesCheck =
  | { ok: true; productionDate: Date | null; expiryDate: Date | null; lotNumber: string | null }
  | { ok: false; error: "bad_date" | "expiry_before_production" | "production_in_future" | "bad_lot" }

// Validates the optional fields from the batch form. today is passed in so
// the rule can be tested; a manufacture date may be up to one day ahead, to
// allow for time zones.
export function checkBatchFacts(
  input: { productionDate?: unknown; expiryDate?: unknown; lotNumber?: unknown },
  today = new Date()
): BatchDatesCheck {
  const rawProd = String(input.productionDate ?? "").trim()
  const rawExp = String(input.expiryDate ?? "").trim()
  const rawLot = String(input.lotNumber ?? "").trim()
  const productionDate = parseDay(rawProd)
  const expiryDate = parseDay(rawExp)
  if ((rawProd && !productionDate) || (rawExp && !expiryDate)) return { ok: false, error: "bad_date" }
  const lotNumber = cleanLotNumber(rawLot)
  if (rawLot && !lotNumber) return { ok: false, error: "bad_lot" }
  if (productionDate && productionDate.getTime() > today.getTime() + 24 * 60 * 60 * 1000) {
    return { ok: false, error: "production_in_future" }
  }
  if (productionDate && expiryDate && expiryDate.getTime() <= productionDate.getTime()) {
    return { ok: false, error: "expiry_before_production" }
  }
  return { ok: true, productionDate, expiryDate, lotNumber }
}

export const BATCH_FACT_ERRORS: Record<string, string> = {
  bad_date: "Enter dates as day, month and year.",
  expiry_before_production: "The expiry date must be after the manufacture date.",
  production_in_future: "The manufacture date cannot be in the future.",
  bad_lot: "Lot numbers can use letters, numbers, spaces and . / - _ only, up to 40 characters.",
}

// Whether the expiry date has passed, judged on the Lagos calendar day.
export function isExpired(expiryDate: Date | null | undefined, now = new Date()): boolean {
  if (!expiryDate) return false
  const lagosToday = new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10)
  return isoDay(expiryDate) < lagosToday
}
