// The pilot stage. When staff move a company to PILOT_APPROVAL, its
// dashboard opens so it can set up products and its brand page and make one
// small batch to test printing and scanning before going live.

// Largest pilot batch.
export const PILOT_MAX_UNITS = 100

// How many pilot batches a company can make.
export const PILOT_MAX_BATCHES = 1

// Onboarding stages in which a company can use the dashboard. Codes from a
// pilot batch can be checked, and the brand page and API work, in both.
export const LIVE_OR_PILOT = ["ACTIVE_PRODUCTION", "PILOT_APPROVAL"] as const

export function isLiveOrPilot(status: string | null | undefined): boolean {
  return LIVE_OR_PILOT.includes(status as (typeof LIVE_OR_PILOT)[number])
}

export type PilotBatchCheck =
  | { ok: true; maxUnits: number }
  | { ok: false; reason: "pilot_used" | "too_many_units" }

// Whether a company in the pilot stage may make this batch.
export function checkPilotBatch(existingPilotBatches: number, quantity: number): PilotBatchCheck {
  if (existingPilotBatches >= PILOT_MAX_BATCHES) return { ok: false, reason: "pilot_used" }
  if (quantity > PILOT_MAX_UNITS) return { ok: false, reason: "too_many_units" }
  return { ok: true, maxUnits: PILOT_MAX_UNITS }
}
