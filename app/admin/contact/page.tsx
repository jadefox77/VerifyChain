import { revalidatePath } from "next/cache"
import { Inbox, Mail, Phone } from "lucide-react"
import { requireAdmin, canWrite, getAdminSession } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { formatDate } from "@/lib/format"

// "Talk to us" messages from the public contact form (/contact). Stored here
// whether or not email is set up, so none are lost.

export default async function ContactRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>
}) {
  const session = await requireAdmin()
  const { show } = await searchParams
  const showHandled = show === "all"
  const canEdit = canWrite(session.user.role)

  const [requests, openCount] = await Promise.all([
    prisma.contactRequest.findMany({
      where: showHandled ? {} : { handled: false },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.contactRequest.count({ where: { handled: false } }),
  ])

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Contact requests</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {openCount} open · from the Talk to us form on the website
          </p>
        </div>
        <a
          href={showHandled ? "/admin/contact" : "/admin/contact?show=all"}
          className="text-xs text-gray-300 border border-gray-700 rounded-lg px-3 py-1.5 hover:bg-gray-800"
        >
          {showHandled ? "Show open only" : "Show handled too"}
        </a>
      </div>

      {requests.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-800 bg-gray-900/40 py-16 text-center">
          <Inbox className="h-8 w-8 text-gray-600" aria-hidden="true" />
          <p className="mt-3 text-sm text-gray-400">No {showHandled ? "" : "open "}contact requests.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className="rounded-xl border border-gray-800 bg-gray-900/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {r.name}
                    {r.company && <span className="font-normal text-gray-400"> · {r.company}</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
                    <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1 hover:text-white">
                      <Mail className="h-3 w-3" aria-hidden="true" />
                      {r.email}
                    </a>
                    {r.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {r.phone}
                      </span>
                    )}
                    {r.industry && <span>{r.industry}</span>}
                    {r.unitsPerMonth && <span>{r.unitsPerMonth} units a month</span>}
                    <span>{formatDate(r.createdAt, true)}</span>
                  </div>
                </div>
                {r.handled ? (
                  <span className="text-xs rounded border border-green-500/20 bg-green-500/10 px-2 py-0.5 text-green-400">
                    Handled {r.handledAt ? formatDate(r.handledAt) : ""}
                  </span>
                ) : (
                  canEdit && (
                    <form action={markHandled}>
                      <input type="hidden" name="id" value={r.id} />
                      <button
                        type="submit"
                        className="text-xs rounded-lg border border-gray-700 px-3 py-1.5 text-gray-200 hover:bg-gray-800"
                      >
                        Mark handled
                      </button>
                    </form>
                  )
                )}
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-300">{r.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

async function markHandled(formData: FormData) {
  "use server"
  const session = await getAdminSession()
  if (!session || !canWrite(session.user.role)) return
  const id = String(formData.get("id") ?? "")
  const updated = await prisma.contactRequest.updateMany({
    where: { id, handled: false },
    data: { handled: true, handledAt: new Date(), handledBy: session.user.id },
  })
  if (updated.count === 1) {
    await prisma.auditLog.create({
      data: { userId: session.user.id, action: "CONTACT_REQUEST_HANDLED", targetType: "ContactRequest", targetId: id },
    })
  }
  revalidatePath("/admin/contact")
}
