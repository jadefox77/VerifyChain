import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, Download, FileSpreadsheet } from "lucide-react"
import { prisma } from "@/lib/prisma"
import { requireWorkspace } from "@/lib/workspace"
import { can } from "@/lib/permissions"
import { formatSerialId } from "@/lib/serial-format"
import { PageHeader } from "@/components/ui/page-header"
import { StatCard } from "@/components/ui/stat-card"
import { Badge, type BadgeTone } from "@/components/ui/badge"
import { buttonPrimary, buttonSecondary, card, cardHeader, cardTitle, fieldLabel, inputBase, tableHead } from "@/lib/ui"
import { formatDate } from "@/lib/format"
import { NIGERIAN_STATES } from "@/lib/nigeria"
import { batchFacts, formatDay, isExpired } from "@/lib/batch-facts"
import { batchDetailRows, engineCopy, screenCopy, shopperTerms } from "@/lib/verify-copy"
import { packagingLabel } from "@/lib/packaging"
import { ResultCard } from "@/components/verify/result-card"
import { BatchNotes } from "@/components/verify/batch-notes"

export const metadata: Metadata = { title: "Batch details" }

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  MINT: { label: "Unopened", tone: "neutral" },
  OPENED: { label: "Opened", tone: "brand" },
  FLAGGED: { label: "Flagged", tone: "bad" },
}

export default async function BatchDetailPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params
  const { manufacturer, role } = await requireWorkspace("viewBatches")

  const batch = await prisma.batch.findFirst({
    where: { id: batchId, manufacturerId: manufacturer.id },
    include: {
      product: true,
      bottles: {
        take: 50,
        orderBy: { createdAt: "asc" },
        include: { cap: true },
      },
      _count: { select: { bottles: true } },
    },
  })

  if (!batch) redirect("/dashboard/batches")

  const [mintCount, openedCount, flaggedCount] = await Promise.all([
    prisma.bottle.count({ where: { batchId: batch.id, status: "MINT" } }),
    prisma.bottle.count({ where: { batchId: batch.id, status: "OPENED" } }),
    prisma.bottle.count({ where: { batchId: batch.id, status: "FLAGGED" } }),
  ])

  const isPaired = batch.product?.authMode !== "SINGLE"
  const terms = shopperTerms({
    packagingType: batch.product?.packagingType ?? null,
    hiddenCodeHint: batch.product?.hiddenCodeHint ?? null,
  })
  const packaging = packagingLabel(batch.product?.packagingType)
  const facts = batchDetailRows(batchFacts(batch), formatDay)
  const expired = isExpired(batch.expiryDate)
  const region = batch.targetRegion
    ? NIGERIAN_STATES.find((s) => s.value === batch.targetRegion)?.label ?? batch.targetRegion
    : null

  return (
    <div className="space-y-8">
      <Link
        href="/dashboard/batches"
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All batches
      </Link>

      <PageHeader
        title={batch.product?.name ?? "Unknown product"}
        description={
          <>
            <span className="font-mono">{batch.batchCode}</span> · Created {formatDate(batch.createdAt)}
            {region && <> · Target state: {region}</>}
          </>
        }
        actions={
          can(role, "exportBatches") && (
          <>
            <a href={`/api/batches/${batch.id}/export`} className={buttonSecondary}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              Serials (CSV)
            </a>
            <a href={`/api/batches/${batch.id}/export-zip`} className={buttonPrimary}>
              <Download className="h-4 w-4" aria-hidden="true" />
              QR codes (ZIP)
            </a>
          </>
          )
        }
      />

      {(batch.isPilot || facts.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
          {batch.isPilot && <Badge tone="neutral">Pilot batch</Badge>}
          {facts.map((f) => (
            <span key={f.label}>
              <span className="text-gray-500 dark:text-gray-400">{f.label}: </span>
              <span className="font-medium text-gray-900 dark:text-white">{f.value}</span>
            </span>
          ))}
          {expired && <Badge tone="warn">Past expiry: shoppers see an amber result</Badge>}
        </div>
      )}

      {can(role, "exportBatches") && (
        <section className={card} aria-labelledby="print-kit">
          <div className={cardHeader}>
            <div>
              <h2 id="print-kit" className={cardTitle}>Print files</h2>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Every download includes a print guide with sizes and placement. For high-volume variable-data printing,
                give your printer the CSV instead.
              </p>
            </div>
          </div>
          <form method="get" action={`/api/batches/${batch.id}/export-zip`} className="grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <label htmlFor="format" className={fieldLabel}>File type</label>
              <select id="format" name="kit" defaultValue="png" className={inputBase}>
                <option value="png">PNG images (400 px)</option>
                <option value="svg">SVG vector files</option>
                <option value="svg-label">SVG with code and &quot;Scan to check&quot; caption</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ecc" className={fieldLabel}>Error correction</label>
              <select id="ecc" name="ecc" defaultValue="H" className={inputBase}>
                <option value="H">High: copes with damage (default)</option>
                <option value="Q">Quartile</option>
                <option value="M">Medium: easier to print small</option>
              </select>
            </div>
            <button type="submit" className={buttonSecondary}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download ZIP
            </button>
          </form>
        </section>
      )}

      <section className={card} aria-labelledby="shopper-preview">
        <div className={cardHeader}>
          <div>
            <h2 id="shopper-preview" className={cardTitle}>What your customers see</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              A preview of a genuine check for this batch, worded for {packaging ? `a ${packaging.toLowerCase()}` : "this product"}. Nothing is scanned.
            </p>
          </div>
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-2">
          {isPaired && (
            <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{screenCopy.stepTwoOfTwo}</p>
              <p className="mt-1 text-base font-semibold text-gray-900 dark:text-white">{screenCopy.scanHiddenTitle(terms)}</p>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
                {screenCopy.scanHiddenSteps(terms).map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          )}
          <div aria-hidden="true" className="[&_h1]:text-lg">
            <ResultCard
              tone={expired ? "warn" : "good"}
              title={expired ? screenCopy.genuineButExpired : isPaired ? screenCopy.genuine : screenCopy.genuineFirstCheck}
              message={
                isPaired
                  ? engineCopy.hiddenGenuine(batch.product?.name ?? "product")
                  : engineCopy.singleGenuine(batch.product?.name ?? "product")
              }
              details={[{ label: "Product", value: batch.product?.name ?? "Unknown product" }, ...facts]}
            />
            <BatchNotes batch={batchFacts(batch)} />
          </div>
        </div>
      </section>

      {batch.notes && (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
          <span className="font-medium text-gray-900 dark:text-white">Notes: </span>
          {batch.notes}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Units" value={batch._count.bottles.toLocaleString()} />
        <StatCard label="Unopened" value={mintCount.toLocaleString()} />
        <StatCard label="Opened" value={openedCount.toLocaleString()} tone="good" />
        <StatCard label="Flagged" value={flaggedCount.toLocaleString()} tone={flaggedCount > 0 ? "bad" : "neutral"} />
      </div>

      <section className={card}>
        <div className={cardHeader}>
          <div>
            <h2 className={cardTitle}>Codes in this batch</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Showing the first {Math.min(50, batch._count.bottles)} of {batch._count.bottles.toLocaleString()}. The CSV
              contains every code.
            </p>
          </div>
          <div className="flex gap-2">
            <Badge tone={isPaired ? "info" : "violet"}>{isPaired ? "Two codes" : "Single code"}</Badge>
            {batch.generationMode === "UNPAIRED" && <Badge tone="warn">Linked on the line</Badge>}
          </div>
        </div>
        <div className="table-scroll">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-800/40">
              <tr>
                <th scope="col" className={tableHead}>Outer code</th>
                {isPaired && terms.topCodeLabel && <th scope="col" className={tableHead}>Top code</th>}
                {isPaired && <th scope="col" className={tableHead}>Hidden code</th>}
                <th scope="col" className={tableHead}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {batch.bottles.map((bottle) => {
                const status = STATUS[bottle.status] ?? STATUS.MINT
                return (
                  <tr key={bottle.id}>
                    <td className="px-4 py-2.5 font-mono text-sm text-gray-900 dark:text-white">{formatSerialId(bottle.serialId)}</td>
                    {isPaired && terms.topCodeLabel && (
                      <td className="px-4 py-2.5 font-mono text-sm text-gray-700 dark:text-gray-300">
                        {bottle.cap ? formatSerialId(bottle.cap.topCode) : <span className="text-gray-400">Not matched yet</span>}
                      </td>
                    )}
                    {isPaired && (
                      <td className="px-4 py-2.5 font-mono text-sm text-gray-500 dark:text-gray-400">
                        {bottle.cap ? `${bottle.cap.hiddenSerialId.slice(0, 8)}...` : <span className="text-gray-400">Not matched yet</span>}
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
