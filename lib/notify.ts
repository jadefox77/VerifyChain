import type { OnboardingStatus } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getBaseUrl } from "@/lib/serial"
import { sendEmailLater, teamInbox } from "@/lib/email"
import { getMonthlyUsage } from "@/lib/plans"
import { lagosDayKey } from "@/lib/lagos-time"
import { formatDate } from "@/lib/format"
import {
  applicationReceivedContent,
  approvedContent,
  paymentDueContent,
  rejectedContent,
  stageChangedContent,
  suspendedContent,
  teamNewApplicationContent,
  usageNearContent,
  type EmailContent,
} from "@/lib/email-templates"

// Emails about a company: who gets them, and when. Every function here
// queues the email to send after the response and never throws, so a
// missing email set-up or an email outage never blocks the action that
// triggered it.

const url = (path: string) => `${getBaseUrl().replace(/\/$/, "")}${path}`

// The owner, plus team members with the admin role.
async function companyRecipients(manufacturerId: string) {
  const m = await prisma.manufacturer.findUnique({
    where: { id: manufacturerId },
    select: {
      companyName: true,
      primaryContact: true,
      phone: true,
      industryType: true,
      estimatedBottlesPerMonth: true,
      subscriptionPlan: true,
      user: { select: { email: true, name: true } },
      teamMembers: { where: { role: "MANUFACTURER_ADMIN" }, select: { email: true } },
    },
  })
  if (!m) return null
  const to = [m.user.email, ...m.teamMembers.map((t) => t.email)].filter(Boolean)
  return { ...m, to: Array.from(new Set(to)), name: m.primaryContact || m.user.name }
}

function queue(to: string[], content: EmailContent | null, idempotencyKey: string) {
  if (!content || to.length === 0) return
  sendEmailLater({ to, ...content, idempotencyKey })
}

async function safely(label: string, fn: () => Promise<void>) {
  try {
    await fn()
  } catch (error) {
    console.error(`[notify] ${label} failed:`, error)
  }
}

export function notifyApplicationReceived(manufacturerId: string) {
  return safely("application received", async () => {
    const r = await companyRecipients(manufacturerId)
    if (!r) return
    queue(
      r.to,
      applicationReceivedContent({ name: r.name, company: r.companyName, statusUrl: url("/onboarding/pending") }),
      `application-received/${manufacturerId}`
    )
    queue(
      teamInbox(),
      teamNewApplicationContent({
        company: r.companyName,
        industry: r.industryType,
        contact: r.primaryContact,
        email: r.user.email,
        phone: r.phone,
        units: r.estimatedBottlesPerMonth,
        adminUrl: url(`/admin/manufacturers/${encodeURIComponent(manufacturerId)}`),
      }),
      `team-new-application/${manufacturerId}`
    )
  })
}

// Called after staff change a company's onboarding status.
export function notifyOnboardingStatus(manufacturerId: string, status: OnboardingStatus) {
  return safely("status change", async () => {
    const r = await companyRecipients(manufacturerId)
    if (!r) return
    // One email per company per status per day, even if a request is retried.
    const key = `onboarding-status/${manufacturerId}/${status}/${lagosDayKey(new Date())}`
    const content =
      status === "ACTIVE_PRODUCTION"
        ? approvedContent({ name: r.name, company: r.companyName, dashboardUrl: url("/dashboard") })
        : status === "REJECTED"
          ? rejectedContent({ name: r.name, company: r.companyName })
          : status === "SUSPENDED"
            ? suspendedContent({ name: r.name, company: r.companyName })
            : stageChangedContent({
                name: r.name,
                company: r.companyName,
                stage: status,
                url: url(status === "PILOT_APPROVAL" ? "/dashboard" : "/onboarding/pending"),
              })
    queue(r.to, content, key)
  })
}

// After a batch is generated: once a month, when usage first reaches 80% of
// the allowance. The month is claimed with a conditional update, so two
// batches finishing together send one email.
export function notifyUsageIfNear(manufacturerId: string) {
  return safely("usage warning", async () => {
    const m = await prisma.manufacturer.findUnique({
      where: { id: manufacturerId },
      select: { subscriptionPlan: true, usageWarnedMonth: true },
    })
    if (!m) return
    const usage = await getMonthlyUsage(manufacturerId, m.subscriptionPlan)
    if (usage.unlimited || usage.state === "ok") return

    const month = lagosDayKey(new Date()).slice(0, 7)
    if (m.usageWarnedMonth === month) return
    const claimed = await prisma.manufacturer.updateMany({
      where: { id: manufacturerId, OR: [{ usageWarnedMonth: null }, { usageWarnedMonth: { not: month } }] },
      data: { usageWarnedMonth: month },
    })
    if (claimed.count !== 1) return

    const r = await companyRecipients(manufacturerId)
    if (!r) return
    queue(
      r.to,
      usageNearContent({
        company: r.companyName,
        used: usage.used,
        limit: usage.limit,
        resetsOn: formatDate(usage.resetsOn),
        billingUrl: url("/dashboard/billing"),
      }),
      `usage-near/${manufacturerId}/${month}`
    )
  })
}

// Called when staff set a company's payment status to past due.
export function notifyPaymentDue(manufacturerId: string) {
  return safely("payment due", async () => {
    const r = await companyRecipients(manufacturerId)
    if (!r) return
    const plan = r.subscriptionPlan.charAt(0) + r.subscriptionPlan.slice(1).toLowerCase()
    queue(
      r.to,
      paymentDueContent({ company: r.companyName, plan, billingUrl: url("/dashboard/billing") }),
      `payment-due/${manufacturerId}/${lagosDayKey(new Date())}`
    )
  })
}
