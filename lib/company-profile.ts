// The company details that the short application leaves out (audit O-09).
// The owner fills them in after sign-up on Company profile, and staff can see
// them in the admin portal as before.

export const PROFILE_FIELDS = [
  "taxId",
  "factoryLocations",
  "productionCapacity",
  "brandPortfolio",
  "technicalContact",
  "complianceOfficer",
  "capSupplier",
  "bottlingLineType",
  "erpSystem",
  "distributionRegions",
] as const

export type ProfileField = (typeof PROFILE_FIELDS)[number]

export const LINE_TYPES = ["Fully automated", "Semi-automated", "Manual", "Mixed"]

export function profileCompletion(m: Partial<Record<ProfileField, string | number | null>>): {
  filled: number
  total: number
  complete: boolean
} {
  const filled = PROFILE_FIELDS.filter((f) => {
    const v = m[f]
    return v !== null && v !== undefined && String(v).trim() !== ""
  }).length
  return { filled, total: PROFILE_FIELDS.length, complete: filled === PROFILE_FIELDS.length }
}
