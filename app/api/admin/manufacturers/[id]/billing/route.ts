import type { SubscriptionPlan, SubscriptionStatus } from "@prisma/client"
import { getAdminSession, isSuperAdmin } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { NextRequest } from "next/server"
import { seeOther } from "@/lib/see-other"
import { notifyPaymentDue } from "@/lib/notify"

// Change a company's plan and payment status. Until a payment provider is
// connected, this is how staff record that an invoice was paid (ACTIVE), is
// overdue (PAST_DUE), or that service was stopped. Every change is written to
// the audit log with the before and after values and the reason given.

const PLANS: SubscriptionPlan[] = ["FREE", "STARTER", "PROFESSIONAL", "ENTERPRISE"]
const STATUSES: SubscriptionStatus[] = ["ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"]

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession()
  if (!session || !isSuperAdmin(session.user.role)) {
    return Response.json({ error: "Unauthorized" }, { status: 403 })
  }

  const { id } = await params
  const back = `/admin/manufacturers/${encodeURIComponent(id)}`
  const form = await req.formData()
  const plan = String(form.get("plan") ?? "") as SubscriptionPlan
  const status = String(form.get("status") ?? "") as SubscriptionStatus
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300)

  if (!PLANS.includes(plan) || !STATUSES.includes(status)) {
    return seeOther(`${back}?billing=invalid`)
  }

  const current = await prisma.manufacturer.findUnique({
    where: { id },
    select: { subscriptionPlan: true, subscriptionStatus: true },
  })
  if (!current) return Response.json({ error: "Not found" }, { status: 404 })

  if (current.subscriptionPlan === plan && current.subscriptionStatus === status) {
    return seeOther(`${back}?billing=unchanged`)
  }

  await prisma.$transaction([
    prisma.manufacturer.update({
      where: { id },
      data: { subscriptionPlan: plan, subscriptionStatus: status },
    }),
    prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "MANUFACTURER_BILLING_CHANGED",
        targetType: "Manufacturer",
        targetId: id,
        before: JSON.stringify({ plan: current.subscriptionPlan, status: current.subscriptionStatus }),
        after: JSON.stringify({ plan, status, reason: reason || null }),
      },
    }),
  ])

  // Tell the company once, when they move into past due.
  if (status === "PAST_DUE" && current.subscriptionStatus !== "PAST_DUE") {
    await notifyPaymentDue(id)
  }

  return seeOther(`${back}?billing=saved`)
}
