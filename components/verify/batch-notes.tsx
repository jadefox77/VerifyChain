import { FlaskConical, TriangleAlert } from "lucide-react"
import type { BatchFacts } from "@/lib/batch-facts"
import { formatDay, isExpired } from "@/lib/batch-facts"
import { batchDetailRows, screenCopy as copy } from "@/lib/verify-copy"

// Manufacture date, expiry and lot number for a genuine result, and whether
// the result should be amber because the product is past its expiry date.
export function batchView(batch: BatchFacts | null | undefined) {
  return {
    rows: batchDetailRows(batch, formatDay),
    expired: isExpired(batch?.expiryDate ? new Date(batch.expiryDate) : null),
  }
}

// Shown under a genuine result: an expiry warning and the pilot marker.
export function BatchNotes({ batch }: { batch: BatchFacts | null | undefined }) {
  if (!batch) return null
  const expired = isExpired(batch.expiryDate ? new Date(batch.expiryDate) : null)
  if (!expired && !batch.pilot) return null
  return (
    <div className="mt-4 space-y-3">
      {expired && batch.expiryDate && (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{copy.expiredNote(formatDay(batch.expiryDate))}</p>
        </div>
      )}
      {batch.pilot && (
        <div className="flex gap-3 rounded-xl border border-gray-200 bg-white p-4 text-left text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
          <p>{copy.pilotNote}</p>
        </div>
      )}
    </div>
  )
}
