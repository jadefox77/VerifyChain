import type { BadgeTone } from "@/components/ui/badge"

export const SEVERITY: Record<string, { label: string; tone: BadgeTone }> = {
  SAFE: { label: "Informational", tone: "neutral" },
  SUSPICIOUS: { label: "Suspicious", tone: "warn" },
  HIGH_CONCERN: { label: "High concern", tone: "bad" },
  CRITICAL: { label: "Critical", tone: "bad" },
}

export const ALERT_TYPE_LABELS: Record<string, string> = {
  INVALID_PAIRING: "Codes do not match",
  MASS_CLONING: "Copied codes",
  GEOGRAPHIC_TELEPORTATION: "Impossible travel",
  SUPPLY_CHAIN_DRIFT: "Outside target state",
  REPEAT_SCAN_ABUSE: "Repeat scans",
  BOT_ACTIVITY: "Automated scanning",
  REFILL_DETECTED: "Possible reused packaging",
  PRODUCTION_PAIRING_FAIL: "Production linking problem",
  SUSPICIOUS_RETAIL_CLUSTER: "Retail cluster",
  IDENTITY_EXHAUSTION: "Code probing",
}

// Scan log reasons are stored with the internal names ("cap", "bottle")
// because the fraud checks match on them. Brands see them in plain words.
const FLAG_REASON_WORDS: [RegExp, string][] = [
  [/^Cap and bottle identity mismatch/, "Hidden code and outer code do not match"],
  [/\(cap already flagged\)/, "(hidden code already flagged)"],
  [/\(cap scanned alone while alert open\)/, "(hidden code scanned alone while an alert is open)"],
  [/^Cap already opened/, "Hidden code used before"],
  [/^Cap re-checked by the shopper who opened it/, "Re-checked by the shopper who first checked it"],
  [/^Cap opened before the bottle label was scanned \(possible refill\)/, "Hidden code used before the outer code was scanned (possible reused packaging)"],
]

export function flagReasonLabel(reason: string | null | undefined): string | null {
  if (!reason) return null
  return FLAG_REASON_WORDS.reduce((text, [pattern, words]) => text.replace(pattern, words), reason)
}
