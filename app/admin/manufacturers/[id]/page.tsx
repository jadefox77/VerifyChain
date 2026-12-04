import { requireAdmin, canWrite, isSuperAdmin } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation"
import Link from "next/link"
import {
  Building2,
  ArrowLeft,
  MapPin,
  Phone,
  Mail,
  Package,
  ShieldAlert,
  Activity,
  ChevronRight,
  Check,
} from "lucide-react"

export const revalidate = 30

const ONBOARDING_STAGES = [
  { key: "PENDING_REVIEW", label: "Pending Review", step: 1 },
  { key: "COMPLIANCE_VERIFICATION", label: "Compliance", step: 2 },
  { key: "TECHNICAL_INTEGRATION", label: "Technical", step: 3 },
  { key: "PILOT_APPROVAL", label: "Pilot", step: 4 },
  { key: "ACTIVE_PRODUCTION", label: "Active", step: 5 },
]

async function getManufacturerProfile(id: string) {
  return prisma.manufacturer.findUnique({
    where: { id },
    include: {
      products: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      batches: {
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          product: { select: { name: true } },
          _count: { select: { bottles: true } },
        },
      },
      alertLogs: {
        where: { resolved: false },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
      adminNotes: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      _count: {
        select: {
          bottles: true,
          scanLogs: true,
          batches: true,
          alertLogs: true,
        },
      },
    },
  })
}

const SEVERITY_CONFIG = {
  SAFE: { style: "bg-green-500/10 text-green-400 border-green-500/20", label: "Safe" },
  SUSPICIOUS: { style: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20", label: "Suspicious" },
  HIGH_CONCERN: { style: "bg-orange-500/10 text-orange-400 border-orange-500/20", label: "High Concern" },
  CRITICAL: { style: "bg-red-500/10 text-red-400 border-red-500/20", label: "Critical" },
}

const BILLING_MESSAGES: Record<string, { text: string; style: string }> = {
  saved: { text: "Plan and payment status saved. The change is in the audit log.", style: "text-green-400" },
  unchanged: { text: "Nothing changed.", style: "text-gray-400" },
  invalid: { text: "Choose a valid plan and status.", style: "text-red-400" },
}

export default async function ManufacturerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ billing?: string }>
}) {
  const session = await requireAdmin()
  const { id } = await params
  const billingMessage = BILLING_MESSAGES[(await searchParams).billing ?? ""]
  const manufacturer = await getManufacturerProfile(id)

  if (!manufacturer) notFound()

  const currentStepIndex = ONBOARDING_STAGES.findIndex(
    (s) => s.key === manufacturer.onboardingStatus
  )

  const canEdit = canWrite(session.user.role)
  const isSuper = isSuperAdmin(session.user.role)

  const fraudRate = manufacturer.fraudRateCached

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-[1400px]">
      {/* Back + header */}
      <div>
        <Link
          href="/admin/manufacturers"
          className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 mb-4 transition-colors"
        >
          <ArrowLeft className="w-3 h-3" />
          Back to Manufacturers
        </Link>

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-gray-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">
                {manufacturer.companyName}
              </h1>
              <p className="text-xs text-gray-500 mt-0.5">
                RC: {manufacturer.rcNumber ?? "Not provided"} ·{" "}
                {manufacturer.industryType ?? "Industry not set"}
              </p>
            </div>
          </div>

          {/* Account actions */}
          {isSuper && (
            <div className="flex items-center gap-2">
              {manufacturer.onboardingStatus === "SUSPENDED" ? (
                <form action={`/api/admin/manufacturers/${id}/activate`} method="POST">
                  <button className="px-3 py-1.5 text-xs bg-green-500/10 text-green-400 border border-green-500/20 rounded-lg hover:bg-green-500/20 transition-colors">
                    Activate Account
                  </button>
                </form>
              ) : (
                <form action={`/api/admin/manufacturers/${id}/suspend`} method="POST">
                  <button className="px-3 py-1.5 text-xs bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg hover:bg-red-500/20 transition-colors">
                    Suspend Account
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Onboarding progress */}
      <div className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs text-gray-400 font-medium">
            Onboarding Status
          </h2>
          {canEdit &&
            manufacturer.onboardingStatus !== "ACTIVE_PRODUCTION" &&
            manufacturer.onboardingStatus !== "REJECTED" &&
            manufacturer.onboardingStatus !== "SUSPENDED" && (
              <AdvanceStageForm
                manufacturerId={id}
                currentStatus={manufacturer.onboardingStatus}
              />
            )}
        </div>

        <div className="flex items-center gap-0">
          {ONBOARDING_STAGES.map((stage, i) => {
            const isDone = i < currentStepIndex
            const isCurrent = i === currentStepIndex
            const isLast = i === ONBOARDING_STAGES.length - 1

            return (
              <div key={stage.key} className="flex items-center flex-1">
                <div className="flex flex-col items-center flex-1">
                  <div
                    className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs mb-1 transition-colors ${
                      isDone
                        ? "bg-green-500/20 border-green-500/40 text-green-400"
                        : isCurrent
                        ? "bg-blue-500/20 border-blue-500/40 text-blue-400"
                        : "bg-gray-800 border-gray-700 text-gray-400"
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" aria-label="Done" /> : stage.step}
                  </div>
                  <span
                    className={`text-[11px] text-center ${
                      isCurrent ? "text-blue-400" : isDone ? "text-green-400" : "text-gray-600"
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
                {!isLast && (
                  <div
                    className={`h-px flex-1 mb-4 ${
                      isDone ? "bg-green-500/30" : "bg-gray-800"
                    }`}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          {
            label: "Total Bottles",
            value: manufacturer._count.bottles.toLocaleString(),
            icon: Package,
          },
          {
            label: "Total Scans",
            value: manufacturer._count.scanLogs.toLocaleString(),
            icon: Activity,
          },
          {
            label: "Active Batches",
            value: manufacturer._count.batches.toLocaleString(),
            icon: Package,
          },
          {
            label: "Fraud Rate",
            value: `${fraudRate.toFixed(1)}%`,
            icon: ShieldAlert,
            accent: fraudRate > 10 ? "text-red-400" : fraudRate > 5 ? "text-orange-400" : "text-green-400",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4"
          >
            <p className="text-xs text-gray-400 mb-2 font-medium">
              {card.label}
            </p>
            <p className={`text-2xl font-bold tabular-nums ${card.accent ?? "text-white"}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Company details */}
        <div className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4 space-y-4">
          <h2 className="text-xs text-gray-400 font-medium">
            Company Details
          </h2>

          <div className="space-y-3">
            {[
              {
                icon: Building2,
                label: "Tax ID",
                value: manufacturer.taxId,
              },
              {
                icon: MapPin,
                label: "Locations",
                value: manufacturer.factoryLocations,
              },
              {
                icon: Phone,
                label: "Phone",
                value: manufacturer.phone,
              },
              {
                icon: Mail,
                label: "Contact",
                value: manufacturer.primaryContact,
              },
            ].map((field) => (
              <div key={field.label} className="flex items-start gap-2">
                <field.icon className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400">
                    {field.label}
                  </p>
                  <p className="text-xs text-gray-300">
                    {field.value ?? "Not provided"}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-gray-800/60 space-y-2">
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Plan</span>
              <span className="text-xs text-blue-400">
                {manufacturer.subscriptionPlan}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Status</span>
              <span className="text-xs text-gray-400">
                {manufacturer.subscriptionStatus}
              </span>
            </div>
            {isSuper && (
              <form
                action={`/api/admin/manufacturers/${id}/billing`}
                method="POST"
                className="space-y-2 rounded-lg border border-gray-800/60 p-3"
              >
                <p className="text-xs text-gray-400 font-medium">Change plan or payment status</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-gray-500">Plan</span>
                    <select
                      name="plan"
                      defaultValue={manufacturer.subscriptionPlan}
                      className="w-full rounded-md border border-gray-700 bg-gray-800 px-2 py-1.5 text-xs text-gray-200"
                    >
                      {["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"].map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-gray-500">Payment status</span>
                    <select
                      name="status"
                      defaultValue={manufacturer.subscriptionStatus}
                      className="w-full rounded-md border border-gray-700 bg-gray-800 px-2 py-1.5 text-xs text-gray-200"
                    >
                      {["ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] text-gray-500">Reason (kept in the audit log)</span>
                  <input
                    name="reason"
                    maxLength={300}
                    placeholder="e.g. Invoice INV-0012 paid by transfer"
                    className="w-full rounded-md border border-gray-700 bg-gray-800 px-2 py-1.5 text-xs text-gray-200"
                  />
                </label>
                <button className="w-full px-3 py-1.5 text-xs bg-blue-500/10 text-blue-300 border border-blue-500/20 rounded-lg hover:bg-blue-500/20 transition-colors">
                  Save plan and status
                </button>
                {billingMessage && <p className={`text-[11px] ${billingMessage.style}`}>{billingMessage.text}</p>}
              </form>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-xs text-gray-400">NAFDAC</span>
              <span className="text-xs text-gray-400 text-right">
                {manufacturer.nafdacNumbers ?? "Not provided"}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-xs text-gray-400">Other approvals</span>
              <span className="text-xs text-gray-400 text-right">
                {manufacturer.otherApprovals ?? "Not provided"}
              </span>
            </div>
          </div>
        </div>

        {/* Recent batches */}
        <div className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs text-gray-400 font-medium">
              Recent Batches
            </h2>
          </div>

          <div className="space-y-2">
            {manufacturer.batches.length === 0 ? (
              <p className="text-xs text-gray-400">No batches yet</p>
            ) : (
              manufacturer.batches.map((batch) => (
                <div
                  key={batch.id}
                  className="flex items-center justify-between py-2 border-b border-gray-800/40 last:border-0"
                >
                  <div>
                    <p className="font-mono text-xs text-gray-300">
                      {batch.batchCode}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {batch.product?.name ?? "No product"} ·{" "}
                      {batch._count.bottles.toLocaleString()} bottles
                    </p>
                  </div>
                  <span className="text-xs text-gray-400">
                    {new Date(batch.createdAt).toLocaleDateString("en-NG", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active alerts */}
        <div className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs text-gray-400 font-medium">
              Active Alerts
            </h2>
            <span className="text-xs text-gray-400">
              {manufacturer._count.alertLogs} total
            </span>
          </div>

          <div className="space-y-2">
            {manufacturer.alertLogs.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-xs text-gray-400">
                  No active alerts
                </p>
              </div>
            ) : (
              manufacturer.alertLogs.map((alert) => {
                const config = SEVERITY_CONFIG[alert.severity]
                return (
                  <div
                    key={alert.id}
                    className="flex items-start gap-2 py-2 border-b border-gray-800/40 last:border-0"
                  >
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded border shrink-0 mt-0.5 ${config.style}`}
                    >
                      {config.label}
                    </span>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      {alert.message}
                    </p>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Admin notes */}
      {canEdit && (
        <div className="bg-gray-900/60 border border-gray-800/60 rounded-xl p-4">
          <h2 className="text-xs text-gray-400 mb-4 font-medium">
            Internal Notes
          </h2>

          <div className="space-y-3 mb-4">
            {manufacturer.adminNotes.length === 0 ? (
              <p className="text-xs text-gray-400">No notes yet</p>
            ) : (
              manufacturer.adminNotes.map((note) => (
                <div
                  key={note.id}
                  className="border border-gray-800/60 rounded-lg p-3"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-500">
                      {note.authorName}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(note.createdAt).toLocaleDateString("en-NG", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-gray-300">{note.content}</p>
                </div>
              ))
            )}
          </div>

          <AddNoteForm manufacturerId={id} />
        </div>
      )}
    </div>
  )
}

// ── Advance Stage Form ─────────────────────────────────────────────────────────

function AdvanceStageForm({
  manufacturerId,
  currentStatus,
}: {
  manufacturerId: string
  currentStatus: string
}) {
  const currentIndex = ONBOARDING_STAGES.findIndex(
    (s) => s.key === currentStatus
  )
  const nextStage = ONBOARDING_STAGES[currentIndex + 1]
  if (!nextStage) return null

  return (
    <form
      action={`/api/admin/manufacturers/${manufacturerId}/advance`}
      method="POST"
    >
      <button
        type="submit"
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-lg hover:bg-blue-500/20 transition-colors"
      >
        Advance to {nextStage.label}
        <ChevronRight className="w-3 h-3" />
      </button>
    </form>
  )
}

// ── Add Note Form ─────────────────────────────────────────────────────────────

function AddNoteForm({ manufacturerId }: { manufacturerId: string }) {
  return (
    <form
      action={`/api/admin/manufacturers/${manufacturerId}/notes`}
      method="POST"
      className="flex gap-2"
    >
      <input
        name="content"
        placeholder="Add an internal note..."
        required
        className="flex-1 bg-gray-800/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-300 placeholder:text-gray-600 focus:outline-none focus:border-gray-600"
      />
      <button
        type="submit"
        className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg text-sm hover:bg-gray-600 transition-colors"
      >
        Add Note
      </button>
    </form>
  )
}